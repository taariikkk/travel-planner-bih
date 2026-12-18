import assert from "node:assert/strict";
import test from "node:test";
import { BIH_PINS, BIH_PROJECTION, BIH_SIZE } from "./bih-geo.ts";
import { kilometresToUnits, projectToBih } from "./bih-projection.ts";

const project = (latitude, longitude) => projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude);

test("projects the generator's own places onto their pins", () => {
  const places = [
    ["Sarajevo", 43.8563, 18.4131],
    ["Banja Luka", 44.7722, 17.191],
    ["Trebinje", 42.7117, 18.3439],
    ["Višegrad", 43.7822, 19.2925],
  ];
  for (const [name, latitude, longitude] of places) {
    const point = project(latitude, longitude);
    const [pinX, pinY] = BIH_PINS[name];
    assert.ok(point, `${name} should be on the map`);
    assert.ok(Math.abs(point[0] - pinX) < 0.15, `${name} x ${point[0]} vs ${pinX}`);
    assert.ok(Math.abs(point[1] - pinY) < 0.15, `${name} y ${point[1]} vs ${pinY}`);
  }
});

test("returns null without coordinates", () => {
  assert.equal(project(null, 18.4), null);
  assert.equal(project(43.8, undefined), null);
});

test("returns null far outside the country", () => {
  assert.equal(project(45.815, 15.9819), null, "Zagreb");
  assert.equal(project(44.8125, 20.4612), null, "Belgrade");
});

test("converts kilometres for the scale bar", () => {
  const units = kilometresToUnits(BIH_PROJECTION, 50);
  assert.ok(units >= 155 && units <= 165, `50 km = ${units} units`);
});
