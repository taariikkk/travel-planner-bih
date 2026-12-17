import assert from "node:assert/strict";
import test from "node:test";
import { riverLine } from "./river-line.ts";

const bends = [0, -0.7, 0.55, -0.9, 0.4, -0.5, 0.8, -0.3, 0];

test("starts and ends at the edges, on the middle line", () => {
  const line = riverLine(1200, 40, bends);
  assert.deepEqual(line.pointAt(0).map(Math.round), [0, 20]);
  assert.deepEqual(line.pointAt(1).map(Math.round), [1200, 20]);
  assert.match(line.d, /^M0 20C/);
});

test("stays inside its box", () => {
  const line = riverLine(900, 40, bends);
  for (let f = 0; f <= 1; f += 0.01) {
    const [x, y] = line.pointAt(f);
    assert.ok(x >= 0 && x <= 900, `x ${x}`);
    assert.ok(y >= 0 && y <= 40, `y ${y}`);
  }
});

test("moves forward along the line as the fraction grows", () => {
  const line = riverLine(1440, 40, bends);
  let previous = -1;
  for (let f = 0; f <= 1; f += 0.05) {
    const [x] = line.pointAt(f);
    assert.ok(x > previous);
    previous = x;
  }
  assert.ok(line.length > 1440, "a meander is longer than a straight line");
});

test("clamps fractions outside 0..1", () => {
  const line = riverLine(600, 40, bends);
  assert.deepEqual(line.pointAt(-2), line.pointAt(0));
  assert.deepEqual(line.pointAt(5), line.pointAt(1));
});
