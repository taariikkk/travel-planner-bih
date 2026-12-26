import assert from "node:assert/strict";
import test from "node:test";
import {
  countTypes, filterStays, isPriceOld, limitNotches, moveLimit, priceScale, scalePosition, scaleTicks, sortStays, stayPoints,
} from "./accommodations.ts";

const stay = (name, minKm, maxKm, extra = {}) => ({
  id: name, name, type: "hotel", latitude: 43.85, longitude: 18.42, distanceKm: 1, pricePerNight: { minKm, maxKm }, ...extra,
});
/** The spread of the real Sarajevo file: 51 to 816 KM. */
const sarajevo = [stay("Han", 51, 108), stay("Story", 53, 184), stay("Stari Grad", 92, 151), stay("Europe", 295, 458), stay("Swissôtel", 411, 816)];

test("the scale runs between round prices around the cheapest and the dearest night", () => {
  assert.deepEqual(priceScale(sarajevo), { minKm: 50, maxKm: 850 });
  assert.deepEqual(priceScale([stay("A", 60, 200)]), { minKm: 60, maxKm: 200 });
});

test("one price still gets a scale with room on both sides", () => {
  const scale = priceScale([stay("A", 100, 100)]);
  assert.ok(scale.minKm < 100 && scale.maxKm > 100);
  assert.ok(scale.maxKm / scale.minKm >= 1.5);
  const lowest = priceScale([stay("A", 5, 5)]);
  assert.ok(lowest.minKm >= 10 && lowest.maxKm / lowest.minKm >= 1.5);
});

test("doubling a price moves it equally far wherever it starts, and nothing leaves the scale", () => {
  const scale = priceScale(sarajevo);
  const step = (km) => scalePosition(scale, km * 2) - scalePosition(scale, km);
  assert.ok(Math.abs(step(50) - step(200)) < 1e-9);
  assert.equal(scalePosition(scale, 50), 0);
  assert.equal(scalePosition(scale, 850), 1);
  assert.equal(scalePosition(scale, 5), 0);
  assert.equal(scalePosition(scale, 5000), 1);
});

test("the ticks are round prices with room for their labels", () => {
  assert.deepEqual(scaleTicks(priceScale(sarajevo)), [50, 100, 200, 400, 800]);
  for (const stays of [[stay("A", 92, 151)], [stay("A", 100, 100)], [stay("A", 40, 1900)], [stay("A", 210, 390)]]) {
    const scale = priceScale(stays);
    const positions = scaleTicks(scale).map((km) => scalePosition(scale, km));
    assert.ok(positions.length >= 2, JSON.stringify(scale));
    positions.slice(1).forEach((position, index) => assert.ok(position - positions[index] >= 0.16, JSON.stringify(scaleTicks(scale))));
  }
});

test("a limit always leaves something to show, and its last step is no limit", () => {
  const notches = limitNotches(sarajevo);
  assert.equal(notches[0], 60);
  assert.equal(notches.at(-1), 850);
  assert.ok(notches.includes(150) && notches.includes(220) && notches.includes(450));
  assert.equal(limitNotches([stay("A", 50, 200)])[0], 50);
});

test("a dragged limit lands on the nearest round price", () => {
  const scale = priceScale(sarajevo);
  const drag = (position, current = null) => moveLimit(sarajevo, current, position, true);
  assert.equal(drag(scalePosition(scale, 148)), 150);
  assert.equal(drag(scalePosition(scale, 151), 150), 150);
  assert.equal(drag(0), 60);
  assert.equal(drag(1), null);
});

test("a key press moves the limit by at least one step, however small the move", () => {
  const at = (km) => scalePosition(priceScale(sarajevo), km);
  const press = (current, position) => moveLimit(sarajevo, current, position, false);
  assert.equal(press(150, at(150) + 0.001), 160);
  assert.equal(press(150, at(150) - 0.001), 140);
  assert.equal(press(null, 0.999), 800);
  assert.equal(press(800, at(800) + 0.001), null);
  assert.equal(press(60, 0), 60);
  // Page Up is a large move, and stays one.
  assert.equal(press(150, at(150) + 0.1), 200);
});

test("the limit lets through whatever can cost that much or less", () => {
  const names = (filter) => filterStays(sarajevo, filter).map(({ name }) => name);
  assert.deepEqual(names({ type: "all", limitKm: null }).length, 5);
  // Story runs to 184 KM, but has nights for less.
  assert.deepEqual(names({ type: "all", limitKm: 92 }), ["Han", "Story", "Stari Grad"]);
  assert.deepEqual(filterStays([stay("A", 60, 80, { type: "hostel" }), stay("B", 60, 80)], { type: "hostel", limitKm: null }).map(({ name }) => name), ["A"]);
});

test("sorts by the lowest price or by distance, and unknown distances come last", () => {
  const stays = [stay("Far", 60, 90, { distanceKm: 9 }), stay("Unknown", 50, 90, { distanceKm: null }), stay("Near", 95, 120, { distanceKm: 0.2 }), stay("Near too", 70, 120, { distanceKm: 0.2 })];
  assert.deepEqual(sortStays(stays, "distance").map(({ name }) => name), ["Near too", "Near", "Far", "Unknown"]);
  assert.deepEqual(sortStays(stays, "price").map(({ name }) => name), ["Unknown", "Far", "Near too", "Near"]);
  assert.equal(stays[0].name, "Far");
});

test("counts only the types there are, in one order", () => {
  assert.deepEqual(countTypes([stay("A", 1, 2, { type: "hostel" }), stay("B", 1, 2), stay("C", 1, 2)]), [{ type: "hotel", count: 2 }, { type: "hostel", count: 1 }]);
});

test("a price is old after six months", () => {
  assert.equal(isPriceOld("2026-12-26", "2026-12-26"), false);
  assert.equal(isPriceOld("2026-12-26", "2027-06-26"), false);
  assert.equal(isPriceOld("2026-12-26", "2027-06-27"), true);
  assert.equal(isPriceOld("2026-06-30", "2026-12-31"), true);
  assert.equal(isPriceOld("2026-08-31", "2027-02-28"), false);
});

test("on the map a stay carries its lowest price", () => {
  const [point] = stayPoints([stay("Europe", 295, 458)], (km) => `from ${km}`);
  assert.deepEqual(point, { id: "Europe", name: "Europe", category: "accommodation", latitude: 43.85, longitude: 18.42, label: "from 295" });
});
