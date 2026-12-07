// Run against the local app/API. Reuses an existing Playwright installation;
// no production test hooks or additional project dependencies are needed.
const { firefox } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const baseURL = process.env.MAP_TEST_URL || 'http://localhost:3000';
const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

(async () => {
  const browser = await firefox.launch({ headless: true });
  try {
    // A successful satellite map fails during interaction, not just at startup.
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    let rejectSatellite = false;
    let satelliteRequests = 0;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/v4/mapbox.satellite/**', async route => {
      satelliteRequests++;
      await route.fulfill(rejectSatellite
        ? { status: 429, contentType: 'application/json', body: '{"message":"Too Many Requests"}' }
        : { status: 200, contentType: 'image/png', body: tile });
    });
    await page.goto(`${baseURL}/destinations/sarajevo`);
    await page.getByText('Satelitski prikaz', { exact: true }).waitFor({ timeout: 45000 });
    await page.getByRole('button', { name: /Prikaži sva mjesta \(/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('Satelitski prikaz', { exact: true }).waitFor({ timeout: 45000 });
    // The first result is an actual database place, not hardcoded test content.
    const result = dialog.locator('button[aria-expanded]').first();
    await result.click();
    await dialog.getByRole('button', { name: 'Zatvori detalje', exact: true }).waitFor();
    await page.waitForTimeout(1500);
    rejectSatellite = true;
    await dialog.getByRole('button', { name: 'Približi', exact: true }).click();
    await dialog.getByRole('button', { name: 'Približi', exact: true }).click();
    await dialog.getByText('Mapa ulica', { exact: true }).waitFor({ timeout: 45000 });
    await dialog.getByRole('button', { name: 'Zatvori detalje', exact: true }).waitFor();
    assert.equal(await result.getAttribute('aria-expanded'), 'true');
    const afterFallback = satelliteRequests;
    await dialog.getByRole('button', { name: 'Udalji', exact: true }).click();
    await page.waitForTimeout(1500);
    assert.equal(satelliteRequests, afterFallback);
    await page.setViewportSize({ width: 390, height: 844 });
    await dialog.getByRole('button', { name: 'Mapa', exact: true }).click();
    await page.screenshot({ path: '/tmp/map-recovery-selected-mobile.png' });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Prikaži sva mjesta \(/ }).click();
    await dialog.getByRole('button', { name: 'Mapa', exact: true }).click();
    await dialog.getByText('Mapa ulica', { exact: true }).waitFor({ timeout: 30000 });
    assert.equal(satelliteRequests, afterFallback, 'reopened maps must reuse fallback');
    assert.deepEqual(errors, []);
    console.log('PASS: healthy satellite, late 429, popup/selection preserved, zoom, mobile, reopen without satellite requests');
    await context.close();

    // All basemap tiles fail: stop rendering/network work and offer a bounded retry.
    const failedContext = await browser.newContext();
    const failed = await failedContext.newPage();
    failed.setDefaultTimeout(20000);
    let requests = 0;
    await failed.route('**/v4/**', async route => {
      requests++;
      await route.fulfill({ status: 429, contentType: 'application/json', body: '{"message":"Too Many Requests"}' });
    });
    await failed.goto(`${baseURL}/destinations/sarajevo`);
    await failed.getByText('Mapa je privremeno nedostupna. Sačekaj minutu prije ponovnog pokušaja.', { exact: true }).waitFor({ timeout: 45000 });
    assert.equal(await failed.locator('.mapboxgl-canvas').count(), 0);
    assert.equal(await failed.getByRole('button', { name: 'Pokušaj ponovo', exact: true }).isDisabled(), true);
    const stopped = requests;
    await failed.waitForTimeout(2000);
    assert.equal(requests, stopped);
    await failed.screenshot({ path: '/tmp/map-recovery-unavailable.png' });
    console.log('PASS: both basemaps rate limited, canvas removed, requests stopped, retry disabled during cooldown');
    await failedContext.close();
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
