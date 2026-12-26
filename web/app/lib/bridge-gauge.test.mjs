import assert from "node:assert/strict";
import test from "node:test";
import { archPath, CALM, GAUGE, surfaceY, waterPath, waterShare } from "./bridge-gauge.ts";

/** Every [x, y] of a path made of absolute commands with coordinate pairs. */
const points = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
const ys = (d) => points(d).map(([, y]) => y);
/** The y of the water's surface alone: the path runs along it and comes back over the bed. */
const surface = (d) => ys(d).filter((y) => y < GAUGE.floor);

test("a trip without a plan or without expenses is dry", () => {
  assert.equal(waterShare(null, 412.4), 0);
  assert.equal(waterShare(800, 0), 0);
  assert.equal(surfaceY(0), GAUGE.floor);
});

test("the plan is the crown of the arch", () => {
  assert.equal(waterShare(800, 800), 1);
  assert.equal(surfaceY(1), GAUGE.crown);
  assert.equal(waterShare(800, 400), 0.5);
  assert.equal(surfaceY(0.5), (GAUGE.floor + GAUGE.crown) / 2);
  assert.equal(Math.min(...ys(archPath())), GAUGE.crown);
});

test("water below the plan stays below the crown, waves included", () => {
  for (const spent of [720, 792, 799.99]) assert.ok(Math.min(...surface(waterPath(waterShare(800, spent), CALM))) > GAUGE.crown + 2, `${spent}`);
});

test("water over the plan is above the crown", () => {
  assert.ok(surfaceY(waterShare(800, 862)) < GAUGE.crown);
  // One fening over a large plan is still over it, to the eye too.
  assert.ok(surfaceY(waterShare(1_000_000, 1_000_000.01)) <= GAUGE.crown - 8);
});

test("water far over the plan, in its highest wave, stays inside the drawing", () => {
  const share = waterShare(800, 8000);
  assert.equal(share, 1.15);
  assert.equal(surfaceY(share), GAUGE.top);
  for (let phase = 0; phase < 7; phase += 0.5) {
    for (const [x, y] of points(waterPath(share, { surge: 1, phase }))) {
      assert.ok(x >= 0 && x <= GAUGE.width, `x ${x}`);
      assert.ok(y >= 0 && y <= GAUGE.height, `y ${y}`);
    }
  }
});

test("the water is one closed shape on the bed, however little there is", () => {
  for (const share of [0, waterShare(1_000_000, 0.01), 0.3, 1.15]) {
    for (const wave of [CALM, { surge: 1, phase: 3 }]) {
      const d = waterPath(share, wave);
      assert.match(d, /^M[^M]+Z$/);
      assert.doesNotMatch(d, /NaN|Infinity|e-/);
      assert.ok(Math.max(...ys(d)) <= GAUGE.floor, `${share} goes under the bed`);
    }
  }
});

test("the first expense wets the bed, even beside a large plan", () => {
  assert.ok(surfaceY(waterShare(1_000_000, 0.01)) <= GAUGE.floor - 3);
});

test("a surge moves the water, a calm surface is not flat", () => {
  assert.notEqual(waterPath(0.5, { surge: 1, phase: 1 }), waterPath(0.5, { surge: 1, phase: 2 }));
  assert.ok(new Set(surface(waterPath(0.5, CALM))).size > 5);
});
