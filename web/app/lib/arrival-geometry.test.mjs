import assert from "node:assert/strict";
import test from "node:test";
import {
  arrivalMode, calloutSide, lensFrame, plateLayout, plateToStage, shouldDrawSarajevoLine, visibleWaterLabels,
} from "../destinations/[slug]/arrival-geometry.ts";

const stage = { width: 1440, height: 900 };
const pin = { x: 1000, y: 600 };
const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test("lensFrame starts as the full, uncut photo", () => {
  const frame = lensFrame(stage, pin, 44, 0);
  near(frame.x, 0);
  near(frame.y, 0);
  near(frame.scale, 1);
  near(frame.clipRadius, (Math.hypot(1440, 900) / 2) * 1.02);
});

test("lensFrame ends as a lens of the given radius on the pin", () => {
  const frame = lensFrame(stage, pin, 44, 1);
  near(frame.x, pin.x - stage.width / 2);
  near(frame.y, pin.y - stage.height / 2);
  near(frame.clipRadius * frame.scale, 44);
});

test("lensFrame shrinks geometrically, clamps t and never grows on the way", () => {
  const endScale = 44 / (Math.min(1440, 900) / 2);
  near(lensFrame(stage, pin, 44, 0.5).scale, Math.sqrt(endScale));
  assert.deepEqual(lensFrame(stage, pin, 44, -1), lensFrame(stage, pin, 44, 0));
  assert.deepEqual(lensFrame(stage, pin, 44, 2), lensFrame(stage, pin, 44, 1));
  const scales = Array.from({ length: 11 }, (_, index) => lensFrame(stage, pin, 44, index / 10).scale);
  for (let index = 1; index < scales.length; index += 1) assert.ok(scales[index] < scales[index - 1]);
});

test("plateLayout keeps the outline's aspect inside its desktop area, centred", () => {
  const aspect = 1000 / 969;
  const box = plateLayout(stage, false, aspect);
  near(box.width / box.height, aspect);
  assert.ok(box.left >= 0.38 * stage.width - 1e-6 && box.left + box.width <= 0.95 * stage.width + 1e-6);
  assert.ok(box.top >= 0.12 * stage.height - 1e-6 && box.top + box.height <= 0.9 * stage.height + 1e-6);
  near(box.left + box.width / 2, ((0.38 + 0.95) / 2) * stage.width);
  near(box.top + box.height / 2, ((0.12 + 0.9) / 2) * stage.height);
});

test("plateLayout uses the upper part of a compact stage", () => {
  const phone = { width: 390, height: 844 };
  const aspect = 1000 / 969;
  const box = plateLayout(phone, true, aspect);
  near(box.width / box.height, aspect);
  assert.ok(box.left >= 0.06 * phone.width - 1e-6 && box.left + box.width <= 0.94 * phone.width + 1e-6);
  assert.ok(box.top >= 0.16 * phone.height - 1e-6 && box.top + box.height <= 0.6 * phone.height + 1e-6);
});

test("plateToStage maps the source corners onto the plate corners", () => {
  const plate = { left: 600, top: 100, width: 500, height: 484.5 };
  const source = { width: 1000, height: 969 };
  assert.deepEqual(plateToStage(plate, [0, 0], source), { x: 600, y: 100 });
  const corner = plateToStage(plate, [1000, 969], source);
  near(corner.x, 1100);
  near(corner.y, 584.5);
});

test("calloutSide keeps the facts on the open side of the pin", () => {
  assert.equal(calloutSide({ x: 1000, y: 300 }, stage), "left");
  assert.equal(calloutSide({ x: 900, y: 300 }, stage), "right");
});

test("visibleWaterLabels drops labels that would sit on the pin", () => {
  const rivers = [{ name: "Neretva", label: [550, 690] }, { name: "Drina", label: [620, 690] }];
  assert.deepEqual(visibleWaterLabels(rivers, [500, 690], 80).map((river) => river.name), ["Drina"]);
});

test("shouldDrawSarajevoLine needs a real distance of at least 3 km", () => {
  for (const value of [null, undefined, Number.NaN, 2.9]) assert.equal(shouldDrawSarajevoLine(value), false);
  assert.equal(shouldDrawSarajevoLine(3), true);
  assert.equal(shouldDrawSarajevoLine(205), true);
});

test("arrivalMode follows what the destination has", () => {
  assert.equal(arrivalMode({ hasPhoto: true, hasCoordinates: true }), "lens");
  assert.equal(arrivalMode({ hasPhoto: false, hasCoordinates: true }), "map");
  assert.equal(arrivalMode({ hasPhoto: true, hasCoordinates: false }), "photo");
  assert.equal(arrivalMode({ hasPhoto: false, hasCoordinates: false }), "plain");
});
