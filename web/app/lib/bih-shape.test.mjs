import assert from "node:assert/strict";
import test from "node:test";
import { BIH_CORE, BIH_OUTLINE, BIH_PINS, BIH_SIZE } from "./bih-geo.ts";
import { bihFrame, bihPathAt, bihScaleAt } from "./bih-shape.ts";

const shape = { size: BIH_SIZE, core: BIH_CORE, outline: BIH_OUTLINE };

function pointsOf(d) {
  return [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
}

function inside([x, y], polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

const viewports = [
  [1440, 900, {}],
  [2560, 1080, {}],
  [390, 844, { fitWidth: 0.86 }],
];

for (const [width, height, options] of viewports) {
  test(`covers the whole ${width}x${height} viewport at the start`, () => {
    const polygon = pointsOf(bihPathAt(shape, bihFrame(shape, width, height, options), 0));
    for (const corner of [[0, 0], [width, 0], [0, height], [width, height], [width / 2, height / 2]]) {
      assert.ok(inside(corner, polygon), `corner ${corner} should be inside the outline`);
    }
  });

  test(`rests fully inside the ${width}x${height} viewport at the end`, () => {
    const frame = bihFrame(shape, width, height, options);
    const points = pointsOf(bihPathAt(shape, frame, 1));
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= width);
    assert.ok(Math.min(...ys) >= 0 && Math.max(...ys) <= height);
    assert.ok(Math.abs(frame.box.left + frame.box.width / 2 - width / 2) < 1, "centred horizontally");
  });
}

test("shrinks steadily from start to end", () => {
  const frame = bihFrame(shape, 1440, 900);
  const scales = [0, 0.25, 0.5, 0.75, 1].map((t) => bihScaleAt(frame, t));
  for (let i = 1; i < scales.length; i++) assert.ok(scales[i] < scales[i - 1]);
  assert.equal(bihScaleAt(frame, 2), frame.endScale);
  assert.equal(bihScaleAt(frame, -1), frame.startScale);
});

test("every decorative pin lies inside the outline", () => {
  const polygon = [];
  for (let i = 0; i < BIH_OUTLINE.length; i += 2) polygon.push([BIH_OUTLINE[i], BIH_OUTLINE[i + 1]]);
  for (const [name, pin] of Object.entries(BIH_PINS)) assert.ok(inside(pin, polygon), `${name} should be inside BiH`);
});
