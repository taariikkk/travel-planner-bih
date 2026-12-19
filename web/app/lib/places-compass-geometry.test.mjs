import assert from "node:assert/strict";
import test from "node:test";
import {
  bearingDegrees, compassPoint, compassRings, formatRingLabel, haversineKm, RING_STEPS_KM,
} from "../destinations/[slug]/places-compass-geometry.ts";

const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test("compassRings picks an outer ring and two rounded inner rings", () => {
  assert.deepEqual(compassRings(8.3), [3, 5, 10]);
  assert.deepEqual(compassRings(0.9), [0.25, 0.5, 1]);
  assert.deepEqual(compassRings(2.4), [1, 2, 3]);
  assert.deepEqual(compassRings(4.2), [1, 3, 5]);
  assert.deepEqual(compassRings(0), [0.25]);
  assert.deepEqual(compassRings(Number.NaN), [0.25]);
  assert.deepEqual(compassRings(42), [3, 5, 10]);
  assert.deepEqual([...RING_STEPS_KM], [0.25, 0.5, 1, 2, 3, 5, 10]);
});

test("compassPoint uses north up, clockwise bearings and an area-true radius", () => {
  const east = compassPoint(90, 4, 4, 100);
  near(east.x, 100, 1e-9);
  near(east.y, 0, 1e-9);
  const north = compassPoint(0, 1, 4, 100);
  near(north.x, 0, 1e-9);
  near(north.y, -50, 1e-9);
  const south = compassPoint(180, 8, 4, 100);
  near(south.x, 0, 1e-9);
  near(south.y, 100, 1e-9);
  const centre = compassPoint(45, -2, 4, 100);
  near(centre.x, 0, 1e-9);
  near(centre.y, 0, 1e-9);
});

test("bearingDegrees reads 0 for north and turns clockwise", () => {
  const origin = { latitude: 43.3, longitude: 17.8 };
  near(bearingDegrees(origin, { latitude: 43.4, longitude: 17.8 }), 0, 0.2);
  near(bearingDegrees(origin, { latitude: 43.3, longitude: 17.9 }), 90, 0.2);
  near(bearingDegrees(origin, { latitude: 43.2, longitude: 17.8 }), 180, 0.2);
  near(bearingDegrees(origin, { latitude: 43.3, longitude: 17.7 }), 270, 0.2);
});

test("haversineKm measures one degree of longitude on the equator", () => {
  near(haversineKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 }), 111.19, 0.05);
});

test("formatRingLabel writes metres below a kilometre", () => {
  assert.equal(formatRingLabel(0.25), "250 m");
  assert.equal(formatRingLabel(0.5), "500 m");
  assert.equal(formatRingLabel(1), "1 km");
  assert.equal(formatRingLabel(10), "10 km");
});
