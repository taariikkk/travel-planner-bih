import assert from "node:assert/strict";
import test from "node:test";
import { COOLDOWN_MS, createMapRecovery, formatCountdown, getMapRecovery, MAP_BASEMAP, MAP_STYLES, mapHttpStatus, rateLimitedMode } from "../destinations/[slug]/map-recovery.ts";

test("starts on the night map with nothing blocked", () => {
  const recovery = createMapRecovery(() => 0);
  assert.deepEqual(recovery.state(), { mode: "night", satelliteRetryAt: null, blockedUntil: null });
  // useSyncExternalStore needs a stable snapshot while nothing changes.
  assert.equal(recovery.state(), recovery.state());
  assert.equal(recovery.satelliteWaitMs(), 0);
  assert.equal(recovery.blockedWaitMs(), 0);
  assert.equal(COOLDOWN_MS, 60_000);
  assert.equal(MAP_STYLES.night, "mapbox://styles/mapbox/standard");
  assert.equal(MAP_STYLES.satellite, "mapbox://styles/mapbox/standard-satellite");
});

test("night basemap is the faded night preset; satellite only uses keys Standard Satellite supports", () => {
  assert.equal(MAP_BASEMAP.night.lightPreset, "night");
  assert.equal(MAP_BASEMAP.night.theme, "faded");
  assert.equal(MAP_BASEMAP.night.show3dObjects, false);
  assert.equal(MAP_BASEMAP.night.showPointOfInterestLabels, false);
  assert.equal(MAP_BASEMAP.satellite.showPointOfInterestLabels, false);
  assert.equal(MAP_BASEMAP.satellite.showTransitLabels, false);
  for (const key of ["theme", "show3dObjects", "colorWater"]) assert.equal(key in MAP_BASEMAP.satellite, false);
});

test("selecting satellite switches when it is not cooling down", () => {
  const recovery = createMapRecovery(() => 0);
  let notifications = 0;
  const stop = recovery.subscribe(() => notifications++);
  assert.equal(recovery.select("satellite"), "satellite");
  assert.equal(recovery.state().mode, "satellite");
  assert.equal(notifications, 1);
  // Selecting the mode already shown changes nothing and notifies nobody.
  assert.equal(recovery.select("satellite"), "satellite");
  assert.equal(notifications, 1);
  stop();
  assert.equal(recovery.select("night"), "night");
  assert.equal(notifications, 1);
});

test("a satellite 429 returns to night and cools satellite down for 60 s", () => {
  let now = 1000;
  const recovery = createMapRecovery(() => now);
  recovery.select("satellite");
  recovery.rateLimited("satellite");
  assert.deepEqual(recovery.state(), { mode: "night", satelliteRetryAt: 61_000, blockedUntil: null });
  assert.equal(recovery.satelliteWaitMs(), 60_000);
  now += 59_999;
  assert.equal(recovery.select("satellite"), "night");
  assert.equal(recovery.state().mode, "night");
  now += 1;
  assert.equal(recovery.satelliteWaitMs(), 0);
  assert.equal(recovery.select("satellite"), "satellite");
  assert.deepEqual(recovery.state(), { mode: "satellite", satelliteRetryAt: null, blockedUntil: null });
});

test("a night 429 blocks the map until the cooldown ends", () => {
  let now = 0;
  const recovery = createMapRecovery(() => now);
  recovery.rateLimited("night");
  assert.equal(recovery.state().blockedUntil, 60_000);
  assert.equal(recovery.blockedWaitMs(), 60_000);
  now = 59_999;
  assert.equal(recovery.retry(), false);
  assert.equal(recovery.blockedWaitMs(), 1);
  now = 60_000;
  assert.equal(recovery.retry(), true);
  assert.deepEqual(recovery.state(), { mode: "night", satelliteRetryAt: null, blockedUntil: null });
});

test("a blocked map cannot switch to satellite, and a repeated night 429 does not extend the block", () => {
  let now = 0;
  const recovery = createMapRecovery(() => now);
  recovery.rateLimited("night");
  now = 20_000;
  assert.equal(recovery.select("satellite"), "night");
  recovery.rateLimited("night");
  assert.equal(recovery.blockedWaitMs(), 40_000);
});

test("a late 429 from a mode no longer shown is ignored", () => {
  let now = 0;
  const recovery = createMapRecovery(() => now);
  recovery.select("satellite");
  recovery.rateLimited("satellite");
  now = 10_000;
  recovery.rateLimited("satellite");
  assert.equal(recovery.satelliteWaitMs(), 50_000);
  assert.equal(recovery.state().mode, "night");
  assert.equal(recovery.state().blockedUntil, null);
});

test("retry without a block is allowed, so a stalled map can load again", () => {
  const recovery = createMapRecovery(() => 0);
  assert.equal(recovery.retry(), true);
  assert.equal(recovery.state().mode, "night");
});

test("the recovery is shared per token", () => {
  const a = getMapRecovery("test-a");
  assert.equal(getMapRecovery("test-a"), a);
  a.select("satellite");
  assert.equal(getMapRecovery("test-a").state().mode, "satellite");
  assert.equal(getMapRecovery("test-b").state().mode, "night");
});

test("classifies HTTP statuses without treating renderer errors as rate limits", () => {
  for (const input of [null, undefined, "429", new Error("renderer"), { status: "429" }]) assert.equal(mapHttpStatus(input), undefined);
  for (const status of [401, 403, 404, 429, 500]) assert.equal(mapHttpStatus(Object.assign(new Error("HTTP"), { status })), status);
});

test("countdown reads as m:ss and rounds up to the next whole second", () => {
  assert.deepEqual([60_000, 42_000, 41_001, 999, 0, -5, Number.NaN].map(formatCountdown), ["1:00", "0:42", "0:42", "0:01", "0:00", "0:00", "0:00"]);
});

const httpError = (url) => Object.assign(new Error("HTTP"), { status: 429, url });

test("a 429 for satellite imagery belongs to satellite even after the switch back to night", () => {
  assert.equal(rateLimitedMode(httpError("https://api.mapbox.com/v4/mapbox.satellite/14/8800/5900@2x.webp?access_token=pk.test"), "night"), "satellite");
  assert.equal(rateLimitedMode(httpError("https://api.mapbox.com/styles/v1/mapbox/standard-satellite?access_token=pk.test"), "night"), "satellite");
  // Anything else belongs to the style being shown.
  assert.equal(rateLimitedMode(httpError("https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/14/8800/5900.vector.pbf"), "satellite"), "satellite");
  assert.equal(rateLimitedMode(httpError("https://api.mapbox.com/styles/v1/mapbox/standard"), "night"), "night");
  assert.equal(rateLimitedMode({ status: 429 }, "night"), "night");
  assert.equal(rateLimitedMode(null, "satellite"), "satellite");
});

test("a late satellite tile 429 after returning to night neither blocks the map nor extends the cooldown", () => {
  let now = 0;
  const recovery = createMapRecovery(() => now);
  recovery.select("satellite");
  recovery.rateLimited(rateLimitedMode(httpError("https://api.mapbox.com/v4/mapbox.satellite/1/0/0.webp"), recovery.state().mode));
  now = 5_000;
  recovery.rateLimited(rateLimitedMode(httpError("https://api.mapbox.com/v4/mapbox.satellite/1/0/1.webp"), recovery.state().mode));
  assert.deepEqual(recovery.state(), { mode: "night", satelliteRetryAt: 60_000, blockedUntil: null });
});
