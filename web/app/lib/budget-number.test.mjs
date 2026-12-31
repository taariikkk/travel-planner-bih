import assert from "node:assert/strict";
import test from "node:test";
import { BUDGET_DIGITS } from "./budget-digits.ts";
import { DIGIT_HEIGHT, digitsPath, layDigits, numberSize, RING_SECONDS, ringHeight, surfaceAt, tiltFor, waterLife, waterPaths } from "./budget-number.ts";
import { formatAmount } from "./i18n.ts";

const lay = (text) => layDigits(text, BUDGET_DIGITS);
const close = (actual, expected, error, message) => assert.ok(Math.abs(actual - expected) <= error, `${message ?? ""} ${actual} is not ${expected} ± ${error}`);
/** Every point of a path that only draws straight lines. */
const pointsOf = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);

/* ---------- The digits ---------- */

test("the digits have an outline for everything an amount is written with", () => {
  for (const language of ["bs", "en"]) {
    for (const amount of [0, 0.01, 1234567.89, 1_000_000]) {
      for (const char of formatAmount(amount, language, "always")) assert.ok(BUDGET_DIGITS.glyphs[char], `${language}: "${char}"`);
    }
  }
});

test("the digits are as high as the water that fills them", () => {
  for (const digit of "0123456789") {
    // The outlines are relative, so their highest point is found by walking them.
    let y = 0;
    let top = 0;
    for (const [, command, numbers] of BUDGET_DIGITS.glyphs[digit].d.matchAll(/([Mlqz])([^Mlqz]*)/g)) {
      const values = (numbers.match(/-?[\d.]+/g) ?? []).map(Number);
      if (command === "M") y = values[1];
      if (command === "l") y += values[1];
      if (command === "q") y += values[3];
      top = Math.min(top, y);
    }
    // The flags of the 1 and the 5 reach a little higher.
    close(-top / BUDGET_DIGITS.units, DIGIT_HEIGHT, 0.03, digit);
  }
});

test("digits stand one after another, and closer where the font asks for it", () => {
  const { digits, width } = lay("1.7");
  assert.deepEqual(digits.map(({ char }) => char), ["1", ".", "7"]);
  const advance = (char) => BUDGET_DIGITS.glyphs[char].advance / BUDGET_DIGITS.units;
  assert.deepEqual(digits.map(({ x }) => x), [0, advance("1"), advance("1") + advance(".")]);
  close(width, advance("1") + advance(".") + advance("7"), 1e-9);
  close(lay("74").width, advance("7") + advance("4") - 142 / BUDGET_DIGITS.units, 1e-9);
});

test("an amount is one outline, with every digit in its place", () => {
  assert.equal(digitsPath("4", BUDGET_DIGITS), BUDGET_DIGITS.glyphs["4"].d);
  assert.equal(digitsPath("", BUDGET_DIGITS), "");
  const starts = (d) => [...d.matchAll(/M(-?[\d.]+) ?(-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
  const rest = (d) => d.replace(/M-?[\d.]+ ?-?[\d.]+/g, "M");
  const text = "1.407,70";
  const { digits } = lay(text);
  // Everything after the first point of an outline is relative to it, so only those points move.
  const expected = digits.flatMap(({ char, x }) => starts(BUDGET_DIGITS.glyphs[char].d).map(([from, y]) => [Math.round(from + x * BUDGET_DIGITS.units), y]));
  const path = digitsPath(text, BUDGET_DIGITS);
  assert.deepEqual(starts(path).map(([x, y]) => [Math.round(x), y]), expected);
  assert.equal(rest(path), [...text].map((char) => rest(BUDGET_DIGITS.glyphs[char].d)).join(""));
  for (const { d } of Object.values(BUDGET_DIGITS.glyphs)) assert.doesNotMatch(d, /[A-LN-Z]/, "only the first points are absolute");
});

test("counting never changes the size of the digits, only another digit does", () => {
  const room = { width: 700, height: 206 };
  const size = numberSize("1.400,00", BUDGET_DIGITS, room);
  for (const text of ["9.999,99", "1.111,11", "7.474,74"]) {
    assert.equal(numberSize(text, BUDGET_DIGITS, room), size);
    assert.ok(lay(text).width * size <= room.width, text);
  }
  assert.ok(numberSize("952,30", BUDGET_DIGITS, room) > size);
  // A short number stops at the height of its room.
  close(numberSize("0,00", BUDGET_DIGITS, room) * DIGIT_HEIGHT, 0.98 * room.height, 1e-9);
});

test("a million fits a narrow phone", () => {
  for (const language of ["bs", "en"]) {
    const text = formatAmount(1_000_000, language, "always");
    const size = numberSize(text, BUDGET_DIGITS, { width: 316, height: 122 });
    assert.ok(lay(text).width * size <= 316);
    assert.ok(size >= 40, `${size}`);
  }
});

/* ---------- The water ---------- */

const BOX = { x: 100, y: 300, size: 290, width: 800 };
const WAVE = 1.6 + 0.012 * BOX.size;
const across = Array.from({ length: 81 }, (_, index) => BOX.x + index * 10);
const mean = (water) => across.reduce((sum, x) => sum + surfaceAt(x, BOX, water), 0) / across.length;

test("a full plan stands at the top of the digits, an empty one at their feet", () => {
  for (const x of across) {
    close(surfaceAt(x, BOX, { level: 1, tilt: 0, time: 3 }), BOX.y - DIGIT_HEIGHT * BOX.size, WAVE);
    close(surfaceAt(x, BOX, { level: 0, tilt: 0, time: 3 }), BOX.y, WAVE + 2);
  }
  assert.ok(mean({ level: 0.7, tilt: 0, time: 0 }) < mean({ level: 0.3, tilt: 0, time: 0 }));
});

test("tilted water rises on one side and falls on the other, and is as much as before", () => {
  const water = { level: 0.5, tilt: 0.16, time: 1 };
  close(mean(water), mean({ ...water, tilt: 0 }), 0.01);
  assert.ok(surfaceAt(BOX.x, BOX, water) < surfaceAt(BOX.x + BOX.width, BOX, water) - 100);
});

test("the more is being written, the more the water tilts, up to a point", () => {
  assert.equal(tiltFor(0), 0);
  assert.ok(tiltFor(0.01) > 0.03);
  assert.ok(tiltFor(10) < tiltFor(100));
  assert.equal(tiltFor(100_000), 0.16);
});

test("the water moves for a while after the last touch, and within five seconds it stands", () => {
  for (const seconds of [0, 1, 2.5]) assert.equal(waterLife(seconds), 1);
  for (const seconds of [5, 60]) assert.equal(waterLife(seconds), 0);
  assert.ok(waterLife(3) > waterLife(4));
});

test("the water is drawn from one side of the digits to the other and down past their feet", () => {
  const { front, back, line } = waterPaths(BOX, { level: 0.68, tilt: 0, time: 0 }, []);
  for (const area of [front, back]) {
    assert.match(area, /^M[^MZ]+Z$/);
    const points = pointsOf(area);
    assert.ok(Math.min(...points.map(([x]) => x)) < BOX.x && Math.max(...points.map(([x]) => x)) > BOX.x + BOX.width);
    assert.ok(Math.max(...points.map(([, y]) => y)) > BOX.y + 0.13 * BOX.size);
  }
  assert.notEqual(front, back);
  assert.ok(front.startsWith(line));
  assert.equal(waterPaths(BOX, { level: 0, tilt: 0, time: 0 }, []), null);
});

/* ---------- Rings ---------- */

const ring = (over) => ({ x: 500, strength: 10, band: null, age: 0, ...over });

test("a ring starts where the water was touched, and fades with time and distance", () => {
  assert.equal(ringHeight(500, null, [ring()]), 10);
  assert.equal(ringHeight(500, null, []), 0);
  const highest = (age) => Math.max(...Array.from({ length: 400 }, (_, index) => Math.abs(ringHeight(500 + index * 2, null, [ring({ age })]))));
  assert.ok(highest(0.3) > highest(1) && highest(1) > highest(2));
  assert.ok(highest(RING_SECONDS) < 0.1);
  assert.equal(ringHeight(900, null, [ring({ age: 0.1 })]), 0);
});

test("the water in the digits and the bands do not move each other, and a band moves the next ones less and less", () => {
  assert.equal(ringHeight(500, 1, [ring()]), 0);
  assert.equal(ringHeight(500, null, [ring({ band: 1 })]), 0);
  const [same, next, second] = [1, 2, 3].map((band) => ringHeight(500, band, [ring({ band: 1 })]));
  assert.equal(same, 10);
  assert.ok(same > next && next > second && second > 0);
});

test("the surface carries the rings", () => {
  const water = { level: 0.5, tilt: 0, time: 0 };
  assert.notEqual(waterPaths(BOX, water, [ring()]).front, waterPaths(BOX, water, []).front);
});
