import assert from "node:assert/strict";
import test from "node:test";
import { EXPENSE_CATEGORIES } from "./budget.ts";
import { bandLength, bandPaths, bandRoom, bandShares, CATEGORY_COLORS, EMPTY_BAND, GHOST_OPACITY, ghostLength, POUR, pourPath, pourWay, SPLASH_SECONDS, splashDrops, thinBand, trackPath } from "./budget-bands.ts";

const pointsOf = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
const extent = (d) => {
  const [xs, ys] = [0, 1].map((axis) => pointsOf(d).map((point) => point[axis]));
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};
const close = (actual, expected, error = 1e-9) => assert.ok(Math.abs(actual - expected) <= error, `${actual} is not ${expected} ± ${error}`);
const totals = (...amounts) => EXPENSE_CATEGORIES.map((category, index) => ({ category, amountKm: amounts[index] }));

/* ---------- Colours ---------- */

const parts = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
const luminance = (colour) => colour.map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
  .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
const contrast = (one, other) => {
  const [dark, light] = [luminance(one), luminance(other)].sort((left, right) => left - right);
  return (light + 0.05) / (dark + 0.05);
};
const NIGHT = parts("#10211d");
const LIMESTONE = parts("#ece6da");

test("every category has a colour, and what is written on it can be read", () => {
  assert.deepEqual(Object.keys(CATEGORY_COLORS), [...EXPENSE_CATEGORIES]);
  const empty = parts(EMPTY_BAND);
  assert.ok(contrast(LIMESTONE, empty) >= 4.5);
  for (const [category, colours] of Object.entries(CATEGORY_COLORS)) {
    const [fill, light, ink] = [colours.fill, colours.light, colours.ink].map(parts);
    assert.ok(contrast(ink, fill) >= 4.5, `${category}: ${contrast(ink, fill)}`);
    // The lighter shade is the one for small marks on the night.
    assert.ok(contrast(light, NIGHT) >= 4.5, `${category}: ${contrast(light, NIGHT)}`);
    // While an amount is being written, the name of an empty band stands on the ghost of its colour.
    const ghost = light.map((part, index) => part * GHOST_OPACITY + empty[index] * (1 - GHOST_OPACITY));
    assert.ok(contrast(LIMESTONE, ghost) >= 4.5, `${category}: ${contrast(LIMESTONE, ghost)}`);
  }
});

/* ---------- Lengths ---------- */

// Measured in Edge, from under the photo: 1440 px wide with "Aktivnosti" and "525,00 KM", and a phone of 390 px.
const TEXT = { start: 68, end: 887, name: 115, amount: 126 };
const PHONE_TEXT = { start: 28, end: 378, name: 101, amount: 105 };
const ROOM = bandRoom(TEXT, true);
const lengths = (amounts, room = ROOM) => bandShares(totals(...amounts)).map((share) => bandLength(share, room));
/** The round end of a band, and the button with the space before it. */
const NOSE = 10;
const BUTTON = 44;

test("the largest amount goes as far as the numbers allow, and the others in proportion", () => {
  for (const [text, wide] of [[TEXT, true], [{ ...TEXT, amount: 179 }, true], [PHONE_TEXT, false], [{ ...PHONE_TEXT, amount: 121 }, false]]) {
    const room = bandRoom(text, wide);
    const [largest, half, , , none] = lengths([500, 250, 100, 20, 0], room);
    const numbers = text.end - BUTTON - text.amount;
    assert.ok(largest + NOSE < numbers && largest + NOSE > numbers - 40, `${text.amount}: ${largest}`);
    close(half - room.name, (largest - room.name) / 2);
    assert.equal(none, 0);
  }
  assert.deepEqual(lengths([0, 0, 0, 0, 0]), [0, 0, 0, 0, 0]);
});

test("the smallest amount still carries the whole name in its colour, also where nothing is left to compare", () => {
  const narrow = { ...PHONE_TEXT, end: 308, amount: 151 };
  for (const [text, wide] of [[TEXT, true], [PHONE_TEXT, false], [narrow, false]]) {
    const [largest, smallest] = lengths([100_000, 0.01, 0, 0, 0], bandRoom(text, wide));
    assert.ok(smallest > text.start + text.name, `${smallest}`);
    assert.ok(largest >= smallest);
  }
});

test("a spring that swings below nothing leaves no band", () => {
  assert.equal(bandLength({ grown: -0.1, share: -0.05 }, ROOM), 0);
});

test("an amount that is being written shows how much the band would grow, and stays before the button", () => {
  const byCategory = totals(500, 100, 0, 0, 0);
  close(ghostLength(byCategory, "food", 100, ROOM), ROOM.name + ROOM.full * 0.4);
  // Next to 500 KM a coffee would not be seen.
  close(ghostLength(byCategory, "food", 0.5, ROOM), ROOM.name + ROOM.full * 0.2 + 8);
  // It may run on under the numbers, never under the button.
  assert.ok(ghostLength(byCategory, "food", 90_000, ROOM) + NOSE < TEXT.end - BUTTON);
  // The first expense of all is the largest at once.
  close(ghostLength(totals(0, 0, 0, 0, 0), "food", 20, ROOM), ROOM.name + ROOM.full);
});

/* ---------- Outlines ---------- */

const BAND = { index: 1, left: 400, right: 1440, top: 500, height: 49, open: 0 };

test("a band runs across its whole row and grows down when it is opened", () => {
  const closed = extent(trackPath(BAND));
  assert.deepEqual([closed.left, closed.right], [400, 1440]);
  close(closed.top, 500, 4);
  close(closed.bottom, 549, 4);
  close(extent(trackPath({ ...BAND, open: 210 })).bottom, 759, 4);
});

test("the coloured part ends round, moves with the rings, and does not grow down with an open band", () => {
  const { fill, line } = bandPaths(BAND, 800, 0, 0);
  const { left, right, bottom } = extent(fill);
  assert.equal(left, 400);
  assert.ok(right > 800 && right < 812);
  assert.ok(bottom < 554);
  assert.ok(extent(bandPaths(BAND, 800, 0, 14).fill).right > right + 8);
  assert.ok(extent(bandPaths({ ...BAND, open: 210 }, 800, 0, 0).fill).bottom < 554);
  // The light lies just under the upper edge.
  assert.ok(extent(line).right <= 800 && extent(line).bottom < 506);
  assert.doesNotMatch(line, /Z/);
});

test("opening a band moves its lower edge without a jump", () => {
  const foot = (open) => extent(bandPaths({ ...BAND, open }, 800, 0, 0).fill).bottom;
  for (let open = 0; open < 60; open++) assert.ok(Math.abs(foot(open + 1) - foot(open)) < 1, `${open}`);
});

/* ---------- The water that pours over ---------- */

const NUMBER = { x: 566, y: 359, size: 208, width: 667 };

test("the water leaves from under the digits and falls into the colour of its band", () => {
  const way = pourWay(NUMBER, 290, BAND, 800);
  assert.ok(way.x < 800 && way.x > NUMBER.x);
  assert.ok(way.bottom > BAND.top && way.bottom < BAND.top + BAND.height);
  // From the feet of the digits where the water stands higher, from its surface where it is low.
  assert.ok(way.top > 290 && way.top < NUMBER.y);
  assert.equal(pourWay(NUMBER, 350, BAND, 800).top, 350);
  // A band that goes farther than the number gets its water from the last digit.
  const far = pourWay(NUMBER, 290, BAND, 1300).x;
  assert.ok(far > NUMBER.x + NUMBER.width / 2 && far < NUMBER.x + NUMBER.width);
});

const WAY = { x: 700, top: 300, bottom: 540, amountKm: 28, wide: true };

test("the water leaves the digits, reaches the band when it is said to, and is gone", () => {
  assert.equal(pourPath(WAY, 0, false), null);
  const start = extent(pourPath(WAY, 0.1, false));
  close(start.top, 300);
  assert.ok(start.bottom < 400);
  close(extent(pourPath(WAY, POUR.hit, false)).bottom, 540);
  assert.ok(extent(pourPath(WAY, 0.6, false)).top > 340);
  assert.equal(pourPath(WAY, POUR.over, false), null);
});

test("taken back, it runs up the same way", () => {
  const start = extent(pourPath(WAY, 0.1, true));
  close(start.bottom, 540);
  assert.ok(start.top > 440);
  close(extent(pourPath(WAY, POUR.hit, true)).top, 300);
  assert.equal(pourPath(WAY, POUR.over, true), null);
});

test("more money is more water, up to a point, and less on a phone", () => {
  const width = (over) => { const { left, right } = extent(pourPath({ ...WAY, ...over }, 0.3, false)); return right - left; };
  assert.ok(width({ amountKm: 4 }) < width({ amountKm: 100 }));
  assert.equal(width({ amountKm: 1000 }), width({ amountKm: 100_000 }));
  assert.ok(width({ amountKm: 100, wide: false }) < width({ amountKm: 100 }));
});

test("drops fly up from where the water hit, fall and are gone", () => {
  const start = splashDrops(0);
  assert.equal(start.length, 8);
  assert.ok(start.every(({ x, y, r }) => x === 0 && y === 0 && r > 2));
  assert.ok(new Set(start.map(({ r }) => Math.round(r))).size >= 3);
  assert.ok(splashDrops(0.1).every(({ y }) => y < 0));
  assert.ok(splashDrops(0.6).every(({ y }) => y > 0));
  assert.deepEqual(splashDrops(SPLASH_SECONDS), []);
});

test("the thin band is the plan, and its colours are what every category took of it", () => {
  const spent = [["accommodation", 100], ["food", 250], ["transport", 0]].map(([category, amountKm]) => ({ category, amountKm }));
  assert.deepEqual(thinBand({ byCategory: spent, plannedKm: 1000, totalKm: 350 }), [{ category: "accommodation", share: 0.1 }, { category: "food", share: 0.25 }]);
  // Over the plan, and without one, the whole band is coloured.
  for (const plan of [200, null]) assert.deepEqual(thinBand({ byCategory: spent, plannedKm: plan, totalKm: 350 }).map(({ share }) => share), [100 / 350, 250 / 350]);
  assert.deepEqual(thinBand({ byCategory: [{ category: "food", amountKm: 0 }], plannedKm: 500, totalKm: 0 }), []);
});
