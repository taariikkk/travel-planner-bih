import assert from "node:assert/strict";
import test from "node:test";
import { archLine, bridgeLayout, dayAt, deckLine, HIGHEST_WATER, keystone, PLAN_SHARE, ringLine, ringStones, slosh, travellerX, wallPath, waterLevel, waterShare } from "./day-bridge.ts";

const near = (actual, expected, slack = 0.02) => assert.ok(Math.abs(actual - expected) <= slack, `${actual} is not ${expected}`);
const cases = [1, 4, 14, 30].flatMap((days) => [[1240, false], [720, false], [328, true]].map(([width, compact]) => ({ width, days, compact })));

test("every day has an arch, and the arches stand side by side between the banks", () => {
  for (const size of cases) {
    const layout = bridgeLayout(size);
    const name = JSON.stringify(size);
    assert.equal(layout.columns.length, size.days, name);
    near(layout.columns.reduce((sum, { width }) => sum + width, 0), layout.length);
    layout.columns.slice(1).forEach((column, index) => near(column.x, layout.columns[index].x + layout.span));
    near(layout.start, (layout.total - layout.length) / 2);
    assert.ok(layout.start >= layout.bank - 0.01, name);
  }
});

test("a day stays wide enough to touch, and on a computer thirty days need no scrolling", () => {
  for (const size of cases) {
    const { span, total } = bridgeLayout(size);
    const [narrowest, widest] = size.compact ? [108, 250] : [36, 440];
    assert.ok(span >= narrowest || (!size.compact && total === size.width), JSON.stringify(size));
    assert.ok(span <= widest, JSON.stringify(size));
  }
  assert.equal(bridgeLayout({ width: 1240, days: 30, compact: false }).total, 1240);
  assert.ok(bridgeLayout({ width: 328, days: 4, compact: true }).total > 328);
  assert.equal(bridgeLayout({ width: 328, days: 1, compact: true }).total, 328);
});

test("nights are the piers between two days, so there is one less of them than days", () => {
  for (const size of cases) {
    const { piers } = bridgeLayout(size);
    assert.equal(piers.length, size.days + 1);
    assert.deepEqual(piers.filter(({ night }) => night !== null).map(({ night }) => night), Array.from({ length: size.days - 1 }, (_, index) => index + 1));
    assert.equal(piers[0].night, null);
    assert.equal(piers.at(-1).night, null);
  }
});

test("the plan is a mark 52 % up the opening, and the highest water still leaves the crown dry", () => {
  for (const size of cases) {
    const layout = bridgeLayout(size);
    const opening = layout.bed - layout.crown;
    assert.equal(PLAN_SHARE, 0.52);
    near(waterLevel(layout, 0), layout.bed);
    near(waterLevel(layout, 1), layout.bed - opening * 0.52);
    near(waterLevel(layout, 9), waterLevel(layout, HIGHEST_WATER));
    assert.ok(waterLevel(layout, HIGHEST_WATER) > layout.crown + 20);
    assert.ok(waterLevel(layout, 1.05) < waterLevel(layout, 1));
    assert.equal(waterLevel(layout, null), layout.bed);
  }
});

test("a ring has an odd number of stones that fill it, so one of them is the keystone in the middle", () => {
  for (const size of cases) {
    const layout = bridgeLayout(size);
    for (const column of [layout.columns[0], layout.columns.at(-1)]) {
      const { count, dash } = ringStones(layout, column);
      assert.equal(count % 2, 1);
      assert.ok(count >= 5);
      assert.ok(dash.split(" ").every((part) => Number(part) > 0), dash);
      const key = keystone(layout, column);
      near(key.x, column.center);
      assert.ok(key.y < layout.crown + 2 && key.height > 0 && key.width > 0);
    }
  }
});

test("the stones get thinner with the arch, or thirty rings would melt into one", () => {
  const ring = (days) => bridgeLayout({ width: 1240, days, compact: false }).ring;
  assert.equal(ring(1), 12);
  assert.ok(ring(30) < 5 && ring(30) >= 4.5);
  assert.equal(bridgeLayout({ width: 328, days: 1, compact: true }).ring, 9);
});

test("before the trip the traveller waits left of the bridge, closer every day", () => {
  for (const size of cases) {
    const layout = bridgeLayout(size);
    const at = [400, 60, 13, 7, 2, 1].map((daysUntil) => travellerX(layout, { daysUntil }));
    for (const x of at) assert.ok(x < layout.start && x >= 0, `${x}`);
    at.slice(1).forEach((x, index) => assert.ok(x >= at[index]));
    assert.ok(at.at(-1) > at[2]);
  }
});

test("on the way the traveller crosses today's arch with the hours, and without dates is nowhere", () => {
  const layout = bridgeLayout({ width: 1240, days: 4, compact: false });
  const second = layout.columns[1];
  near(travellerX(layout, { currentDay: 2, dayShare: 0 }), second.x);
  near(travellerX(layout, { currentDay: 2, dayShare: 0.5 }), second.center);
  near(travellerX(layout, { currentDay: 2, dayShare: 4 }), second.x + second.width);
  assert.equal(travellerX(layout, null), null);
});

test("the day under a point never falls off the bridge", () => {
  const layout = bridgeLayout({ width: 1240, days: 4, compact: false });
  layout.columns.forEach((column, index) => assert.equal(dayAt(layout, column.center), index + 1));
  assert.equal(dayAt(layout, -50), 1);
  assert.equal(dayAt(layout, 5000), 4);
});

test("the road climbs to the middle and ends as high as it began", () => {
  const layout = bridgeLayout({ width: 1240, days: 4, compact: false });
  near(layout.roadAt(layout.start), layout.deck);
  near(layout.roadAt(layout.start + layout.length), layout.deck);
  near(layout.roadAt(layout.total / 2), layout.deck - layout.hump);
});

test("nothing is drawn as NaN, even before the page knows its width", () => {
  for (const size of [...cases, { width: 0, days: 4, compact: true }, { width: 0, days: 0, compact: false }]) {
    const layout = bridgeLayout(size);
    for (const column of layout.columns) {
      const drawn = [archLine(layout, column), ringLine(layout, column), wallPath(layout, column), deckLine(layout, column), keystone(layout, column).path, ringStones(layout, column).dash];
      for (const path of drawn) assert.doesNotMatch(path, /NaN|undefined|Infinity/);
    }
    assert.ok(Number.isFinite(travellerX(layout, { daysUntil: 0 })));
    assert.ok(layout.columns.length >= 1);
  }
});

test("the water rises a little too high, falls back and settles exactly on its new level", () => {
  const at = Array.from({ length: 101 }, (_, index) => slosh(index / 100));
  assert.equal(at[0], 0);
  assert.equal(at[100], 1);
  assert.ok(Math.max(...at) > 1.02 && Math.max(...at) < 1.3);
  assert.ok(Math.abs(at[95] - 1) < 0.01);
});

test("the water is what was spent of the plan", () => {
  assert.equal(waterShare(null, 412.4), 0);
  assert.equal(waterShare(800, 0), 0);
  assert.equal(waterShare(800, 400), 0.5);
  assert.equal(waterShare(800, 800), 1);
  assert.equal(waterShare(800, 8000), HIGHEST_WATER);
});

test("close to the plan the eye can still tell on which side of it the water is", () => {
  for (const spent of [792, 799.99]) assert.equal(waterShare(800, spent), 0.97);
  // One fening over a large plan is over it.
  assert.equal(waterShare(1_000_000, 1_000_000.01), 1.04);
  // And the first expense wets the bed.
  assert.equal(waterShare(1_000_000, 0.01), 0.015);
});
