import assert from "node:assert/strict";
import test from "node:test";
import {
  bandHeights, bankLine, bankStiffness, creditsFit, crest, nameScale, photoFrame, softPath, SPILL, sentenceSize, sideBySide, stripEdges, stripLook, stripOutline, underline,
} from "./landscape-strips.ts";

const COUNT = 9;
const none = Array(COUNT).fill(false);
const pick = (...indexes) => none.map((_, index) => indexes.includes(index));
const widths = (edges) => edges.slice(1).map((edge, index) => edge - edges[index]);
const near = (actual, expected, delta = 0.01) => assert.ok(Math.abs(actual - expected) <= delta, `${actual} is not ${expected}`);

test("starts with nine equal landscapes from edge to edge", () => {
  for (const [width, wide] of [[1440, true], [900, true], [390, false], [768, false]]) {
    const edges = stripEdges({ picked: none, hovered: null, width, wide });
    assert.equal(edges.length, COUNT + 1);
    assert.equal(edges[0], 0);
    near(edges.at(-1), width);
    for (const strip of widths(edges)) near(strip, width / COUNT);
  }
});

test("opens the hovered landscape a little and the picked one a lot, still from edge to edge", () => {
  const hovered = widths(stripEdges({ picked: none, hovered: 3, width: 1440, wide: true }));
  near(hovered[3] / hovered[0], 1.95);

  const picked = stripEdges({ picked: pick(3, 5), hovered: 0, width: 1440, wide: true });
  const [first, second] = widths(picked);
  near(widths(picked)[3] / second, 2.6);
  near(first / second, 1.65);
  near(picked.at(-1), 1440);

  const again = widths(stripEdges({ picked: pick(3), hovered: 3, width: 1440, wide: true }));
  near(again[3] / again[0], 2.8);
});

test("on a phone keeps the closed ones wide enough to press and swipes to the rest", () => {
  const edges = stripEdges({ picked: pick(3), hovered: null, width: 390, wide: false });
  const strips = widths(edges);
  assert.equal(strips[3], 164);
  assert.ok(strips.every((strip) => strip >= 46));
  assert.equal(edges.at(-1), 8 * 46 + 164);
});

test("shares the room that is left on a tablet among the closed ones", () => {
  const edges = stripEdges({ picked: pick(0), hovered: null, width: 768, wide: false });
  near(edges.at(-1), 768);
  near(widths(edges)[1], (768 - 164) / 8);
  const all = stripEdges({ picked: none.map(() => true), hovered: null, width: 390, wide: false });
  assert.equal(all.at(-1), 9 * 164);
});

test("beside a computer a closed landscape stays wide enough for its name, however many are open", () => {
  for (const width of [900, 1024, 1280, 1440, 1920]) for (let open = 1; open < COUNT; open += 1) for (const hovered of [null, 0, COUNT - 1]) {
    const picked = Array.from({ length: COUNT }, (_, index) => index < open);
    const edges = stripEdges({ picked, hovered, width, wide: true });
    const strips = edges.slice(1).map((edge, index) => edge - edges[index]);
    near(edges.at(-1), width);
    const closed = strips.filter((_, index) => !picked[index]);
    assert.ok(Math.min(...closed) >= 67.99, `${open} open of ${width}: ${closed}`);
    assert.ok(Math.min(...strips.slice(0, open)) > Math.max(...closed.slice(0, -1), 0), `${open} open of ${width}: ${strips}`);
    if (hovered === COUNT - 1 && open < COUNT - 1) assert.ok(strips[COUNT - 1] > strips[COUNT - 2]);
  }
});

test("the light and the names tell a picked landscape from the rest", () => {
  const look = (open, near, any) => stripLook({ open, near, any });
  assert.deepEqual(look(false, false, false), { veil: 0.2, name: 0.56 });
  assert.deepEqual(look(false, true, false), { veil: 0.06, name: 0.8 });
  assert.deepEqual(look(false, false, true), { veil: 0.56, name: 0.44 });
  assert.deepEqual(look(false, true, true), { veil: 0.06, name: 0.62 });
  for (const near of [true, false]) assert.deepEqual(look(true, near, true), { veil: 0, name: 1 });
});

test("a bank follows sooner the closer it is to the touched landscape", () => {
  assert.equal(bankStiffness(4, 3.5), 150);
  assert.ok(bankStiffness(3, 3) > bankStiffness(7, 3));
  assert.equal(bankStiffness(3, 3), bankStiffness(4, 3));
});

test("neighbours share one bank, which starts at the crest and never leaves the spill of the picture", () => {
  for (const wide of [true, false]) for (const height of [240, 396, 636, 1000]) for (let bank = 1; bank < COUNT; bank += 1) {
    const line = bankLine(bank, 500, { count: COUNT, height, wide, speed: 4000, time: 1.3 });
    assert.ok(Math.abs(line[0][1] - crest(line[0][0], wide)) < 0.5, `bank ${bank} starts at ${line[0]}`);
    near(line.at(-1)[1], height + 3);
    for (const [x] of line) assert.ok(Math.abs(x - 500) <= SPILL[wide ? "wide" : "phone"], `bank ${bank} at ${x}`);
  }
});

test("the banks are calm where the names and the lines stand, and straight at the edges of the page", () => {
  for (let bank = 1; bank < COUNT; bank += 1) {
    for (const [x, y] of bankLine(bank, 0, { count: COUNT, height: 400, wide: true, speed: 0, time: 0 })) if (y > 330) assert.ok(Math.abs(x) < 5, `bank ${bank}: ${x}`);
  }
  for (const [bank, x] of [[0, -SPILL.wide], [COUNT, 1440 + SPILL.wide]]) {
    const line = bankLine(bank, bank === 0 ? 0 : 1440, { count: COUNT, height: 400, wide: true, speed: 900, time: 2 });
    assert.ok(line.every((point) => point[0] === x));
  }
});

test("a landscape is closed by the crest, its right bank and its left bank", () => {
  const options = { count: COUNT, height: 400, wide: true, speed: 0, time: 0 };
  const left = bankLine(3, 480, options);
  const right = bankLine(4, 640, options);
  const [top, down, up] = stripOutline(left, right, true);
  assert.deepEqual([top[0][0], top.at(-1)[0]], [left[0][0], right[0][0]]);
  for (const [x, y] of top) near(y, crest(x, true));
  assert.deepEqual(down, right);
  assert.deepEqual(up, [...left].reverse());
});

test("a drawn line is round between its ends, and the same from both sides", () => {
  assert.equal(softPath([[0, 0], [10, 10], [0, 20]]), "M0.0 0.0L5.0 5.0Q10.0 10.0 5.0 15.0L0.0 20.0");
  assert.equal(softPath([[0, 0], [8, 0]], [[8, 0], [8, 4], [0, 4]]), "M0.0 0.0L8.0 0.0L8.0 0.0L8.0 2.0Q8.0 4.0 4.0 4.0L0.0 4.0");
  const line = bankLine(3, 480, { count: COUNT, height: 900, wide: false, speed: 800, time: 2 });
  const points = (path) => path.match(/-?[\d.]+ -?[\d.]+/g);
  assert.deepEqual(points(softPath([...line].reverse())), points(softPath(line)).reverse());
});

test("the photo always covers its strip, zoomed or following the mouse", () => {
  for (const width of [0, 26, 43, 164, 353, 900]) for (const height of [236, 396, 1000]) for (const zoom of [1, 1.07]) for (const shift of [-13, 0, 13]) {
    const spill = SPILL.wide;
    const { scale, x, y } = photoFrame({ width, height, spill, zoom, shift, focusY: 0.42 });
    assert.ok(x <= 0 && x + 525 * scale >= width + 2 * spill - 0.01, `${width} x ${height}: ${x}`);
    assert.ok(y <= 0.01 && y + 700 * scale >= height - 0.01, `${width} x ${height}: ${y}`);
  }
});

test("a name is as big as asked for unless its landscape is too narrow", () => {
  assert.equal(nameScale({ wanted: 0.56, width: 160, nameWidth: 170, open: 0, wide: true }), 0.56);
  near(nameScale({ wanted: 1, width: 160, nameWidth: 200, open: 1, wide: true }), (160 - 36) / 200);
  assert.equal(nameScale({ wanted: 1, width: 0, nameWidth: 200, open: 0, wide: true }), 0.1);
});

test("the line under a name grows to the width of an open landscape", () => {
  const closed = underline({ left: 100, width: 160, nameWidth: 120, scale: 0.5, open: 0, wide: true });
  assert.deepEqual(closed, { from: 150, to: 210 });
  const open = underline({ left: 100, width: 360, nameWidth: 120, scale: 1, open: 1, wide: true });
  assert.deepEqual(open, { from: 126, to: 434 });
});

test("a credit and a standing name share a column only while there is room for both", () => {
  // The longest credit and name of the nine, in Bosnian and in English, on a phone 844 px tall.
  assert.equal(sideBySide(329.2, 263), 0);
  assert.equal(sideBySide(329.2, 291), 1);
  assert.equal(sideBySide(657, 291), 0);
  const between = sideBySide(325, 263);
  assert.ok(between > 0 && between < 1);
});

test("a small phone keeps enough height for a credit above the name of an open landscape", () => {
  for (const screen of [390, 568, 667, 740]) assert.equal(bandHeights({ screen, top: 232, wide: false }).chosen, 292);
  assert.ok(bandHeights({ screen: 844, top: 232, wide: false }).chosen > 292);
});

test("a credit ends above the name of an open landscape, and is left out where the browser makes all text larger", () => {
  // The longest credit and the name on a phone, at the usual size, at 120% and at 150%.
  for (const height of [292, 329, 336]) assert.equal(creditsFit({ height, credit: 188, name: 34 }), true);
  assert.equal(creditsFit({ height: 336, credit: 226, name: 41 }), true);
  assert.equal(creditsFit({ height: 292, credit: 226, name: 41 }), false);
  assert.equal(creditsFit({ height: 336, credit: 283, name: 51 }), false);
});

test("fills the first screen, then leaves room for the first place", () => {
  assert.deepEqual(bandHeights({ screen: 900, top: 264, wide: true }), { start: 636, chosen: 396 });
  assert.deepEqual(bandHeights({ screen: 500, top: 264, wide: true }), { start: 300, chosen: 300 });
  assert.deepEqual(bandHeights({ screen: 1600, top: 264, wide: true }), { start: 1000, chosen: 470 });
  const phone = bandHeights({ screen: 844, top: 190, wide: false });
  assert.equal(phone.start, 654);
  near(phone.chosen, 329.16);
});

test("keeps the sentence in one line while it is still a headline, then takes two", () => {
  assert.deepEqual(sentenceSize(800, 1344), { size: 64, lines: 1 });
  const smaller = sentenceSize(2000, 1344);
  assert.equal(smaller.lines, 1);
  assert.ok(smaller.size < 64 && (2000 * smaller.size) / 64 <= 1344);
  const two = sentenceSize(2700, 928);
  assert.equal(two.lines, 2);
  assert.ok(two.size >= 26 && two.size <= 40);
  assert.ok((2700 * two.size) / 64 / 2 < 928);
});
