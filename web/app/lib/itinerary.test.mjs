import assert from "node:assert/strict";
import test from "node:test";
import {
  dayItems, defaultDuration, distanceBetween, formatClock, formatDuration, insertPosition, ITINERARY_LIMITS, itemName, lastPlaceBefore, layoutOf,
  moveBetween, nearestTo, neighbourOf, normalizeNotes, normalizeTitle, placeOfDay, plannedDays, reorderDay, stepDuration, syncLayout, weatherPoint,
} from "./itinerary.ts";

function place(id, category = "attraction", latitude = 43.337, longitude = 17.815) {
  return { id, name: id.toUpperCase(), category, latitude, longitude };
}

function item(id, order, overrides = {}) {
  return { id, order, title: null, startTime: null, durationMinutes: null, travelMode: null, notes: null, place: place(`place-${id}`), ...overrides };
}

function day(dayNumber, ...ids) {
  return { id: `day-${dayNumber}`, dayNumber, date: null, accommodation: null, items: ids.map((id, order) => item(id, order)) };
}

const layout = (...days) => days.map(([dayNumber, ...itemIds]) => ({ dayNumber, itemIds }));

test("layoutOf reads the items of each day by their order", () => {
  const shuffled = { ...day(1), items: [item("b", 1), item("c", 2), item("a", 0)] };
  assert.deepEqual(layoutOf([shuffled, day(2)]), layout([1, "a", "b", "c"], [2]));
});

test("reorderDay replaces the items of one day only", () => {
  const before = layout([1, "a", "b"], [2, "c"]);
  assert.deepEqual(reorderDay(before, 1, ["b", "a"]), layout([1, "b", "a"], [2, "c"]));
  assert.deepEqual(before, layout([1, "a", "b"], [2, "c"]));
});

test("a drag between days reads as one move once both days have changed", () => {
  const days = [day(1, "a", "b"), day(2, "c", "d")];
  const left = reorderDay(layoutOf(days), 1, ["a"]);
  const joined = reorderDay(left, 2, ["c", "b", "d"]);
  assert.deepEqual(moveBetween(days, joined, "b"), { dayNumber: 2, position: 1 });
});

test("moveBetween reads a new place in the same day and ignores an item dropped where it was", () => {
  const days = [day(1, "a", "b", "c")];
  assert.deepEqual(moveBetween(days, layout([1, "b", "c", "a"]), "a"), { dayNumber: 1, position: 2 });
  assert.equal(moveBetween(days, layoutOf(days), "a"), null);
  assert.equal(moveBetween(days, layoutOf(days), "gone"), null);
});

test("syncLayout follows items that came or went while one was held", () => {
  const held = layout([1, "b", "a"], [2, "gone"]);
  assert.deepEqual(syncLayout(held, [day(1, "a", "b", "new"), day(2)]), layout([1, "b", "a", "new"], [2]));
  // A day that was removed takes its items along; one that was added is there to drop into.
  assert.deepEqual(syncLayout(layout([1, "a"], [2, "b"]), [day(1, "a"), day(3)]), layout([1, "a"], [3]));
});

test("dayItems lists the items of every day in the held order, wherever the server has them", () => {
  const days = [day(1, "a", "b"), day(2)];
  const shown = dayItems(days, layout([1, "a"], [2, "b"]));
  assert.deepEqual(shown.map((entry) => [entry.day.dayNumber, entry.items.map(({ id }) => id)]), [[1, ["a"]], [2, ["b"]]]);
});

test("insertPosition keeps places added in a row in the order they were added", () => {
  assert.equal(insertPosition(["a", "b"], []), null);
  assert.equal(insertPosition(["a", "b"], ["a"]), 1);
  assert.equal(insertPosition(["a", "x", "b"], ["a", "x"]), 2);
  // The last one was taken back: the next one goes after the one before it.
  assert.equal(insertPosition(["a", "x", "b"], ["a", "x", "y"]), 2);
  assert.equal(insertPosition(["b"], ["a"]), null);
});

test("neighbourOf finds the item that takes the focus when one leaves", () => {
  assert.equal(neighbourOf(["a", "b", "c"], "b"), "c");
  assert.equal(neighbourOf(["a", "b", "c"], "c"), "b");
  assert.equal(neighbourOf(["a"], "a"), null);
  assert.equal(neighbourOf(["a"], "gone"), null);
});

test("defaultDuration depends on the kind of place", () => {
  const minutes = (category) => defaultDuration(item("a", 0, { place: place("p", category) }));
  assert.deepEqual(["restaurant", "museum", "historic", "attraction", "viewpoint"].map(minutes), [60, 60, 45, 30, 30]);
  assert.deepEqual(["peak", "waterfall", "cave"].map(minutes), [90, 90, 90]);
  // Places seeded before the import use Bosnian categories.
  assert.deepEqual(["Restoran", "Atrakcija"].map(minutes), [60, 30]);
  assert.equal(minutes("something new"), 45);
  assert.equal(defaultDuration(item("a", 0, { place: null, title: "Ručak" })), 60);
});

test("stepDuration walks quarter hours and stays within the limits", () => {
  assert.equal(stepDuration(60, 1), 75);
  assert.equal(stepDuration(60, -1), 45);
  // Off the grid it goes to the next quarter hour, not past it.
  assert.equal(stepDuration(50, 1), 60);
  assert.equal(stepDuration(50, -1), 45);
  assert.equal(stepDuration(15, -1), 5);
  assert.equal(stepDuration(5, -1), 5);
  assert.equal(stepDuration(5, 1), 15);
  assert.equal(stepDuration(720, 1), 720);
});

test("formatDuration and formatClock are short and leave out what is zero", () => {
  assert.deepEqual([5, 60, 75, 720].map(formatDuration), ["5 min", "1 h", "1 h 15 min", "12 h"]);
  assert.equal(formatClock("09:05:00"), "09:05");
  assert.equal(formatClock("12:30"), "12:30");
  assert.equal(formatClock(null), "");
});

test("text fields are trimmed like on the server", () => {
  assert.equal(normalizeNotes("  Ponesi vodu \n"), "Ponesi vodu");
  assert.equal(normalizeNotes("  \n "), null);
  assert.equal(normalizeTitle("  Ručak "), "Ručak");
  assert.equal(normalizeTitle("   "), null);
  assert.equal(normalizeTitle("a".repeat(ITINERARY_LIMITS.titleLength + 5)).length, 120);
});

test("plannedDays says on which days a place already is", () => {
  const bridge = place("bridge");
  const days = [
    { ...day(1), items: [item("a", 0, { place: bridge }), item("b", 1, { place: bridge })] },
    { ...day(2), items: [item("c", 0, { place: null, title: "Ručak" })] },
    { ...day(3), items: [item("d", 0, { place: bridge })] },
  ];
  assert.deepEqual([...plannedDays(days)], [["bridge", [1, 3]]]);
});

test("distanceBetween is the straight line in kilometres", () => {
  const mostar = { latitude: 43.3438, longitude: 17.8078 };
  const sarajevo = { latitude: 43.8563, longitude: 18.4131 };
  assert.ok(Math.abs(distanceBetween(mostar, sarajevo) - 75) < 1);
  assert.equal(distanceBetween(mostar, mostar), 0);
});

test("lastPlaceBefore is where the traveller comes from when the next place is added", () => {
  const free = item("lunch", 1, { place: null, title: "Ručak" });
  const days = [{ ...day(1), items: [item("a", 0), free, item("b", 2)] }, day(2), day(3, "c")];
  assert.equal(lastPlaceBefore(days, 1, null).id, "place-b");
  assert.equal(lastPlaceBefore(days, 1, 2).id, "place-a");
  // Before the first stop of a day it is the last stop of an earlier one.
  assert.equal(lastPlaceBefore(days, 2, null).id, "place-b");
  assert.equal(lastPlaceBefore(days, 3, 0).id, "place-b");
  assert.equal(lastPlaceBefore(days, 1, 0), null);
  assert.equal(lastPlaceBefore([day(1)], 1, null), null);
});

test("nearestTo skips destinations without a known location", () => {
  const at = (id, latitude, longitude) => ({ id, latitude, longitude });
  const destinations = [at("mostar", 43.34, 17.81), at("unknown", null, null), at("sarajevo", 43.86, 18.41)];
  assert.equal(nearestTo(destinations, { latitude: 43.8, longitude: 18.3 }).id, "sarajevo");
  assert.equal(nearestTo([at("unknown", null, null)], { latitude: 43.8, longitude: 18.3 }), null);
});

test("a day is where its first place is, else where the days before it ended, else at the first destination", () => {
  const at = (id, order, latitude, longitude) => item(id, order, { place: place(id, "historic", latitude, longitude) });
  const free = item("lunch", 0, { place: null, title: "Ručak" });
  const days = [day(1), { ...day(2), items: [at("tekija", 2, 43.257, 17.903), at("most", 1, 43.337, 17.815), free] }, { ...day(3), items: [free] }, day(4)];
  const destinations = [{ latitude: null, longitude: null }, { latitude: 44.34, longitude: 17.27 }];
  const where = (dayNumber, trip = { days, destinations }) => { const point = placeOfDay(trip, dayNumber); return point && [point.latitude, point.longitude]; };
  assert.deepEqual([1, 2, 3, 4].map((dayNumber) => where(dayNumber)), [[44.34, 17.27], [43.337, 17.815], [43.257, 17.903], [43.257, 17.903]]);
  assert.equal(where(1, { days: [day(1)], destinations: [{ latitude: null, longitude: null }] }), null);
});

test("a day without places is where the traveller wakes up, or else where the night after it is spent", () => {
  const hotel = (id, latitude) => ({ id, name: id, type: "hotel", latitude, longitude: 18 });
  const [mostar, sarajevo] = [hotel("mostar", 43.34), hotel("sarajevo", 43.86)];
  const destinations = [{ latitude: 44.34, longitude: 17.27 }];
  const where = (days, dayNumber) => placeOfDay({ days, destinations }, dayNumber).latitude;

  // The hotel is later than the places of its day.
  const days = [{ ...day(1, "a"), accommodation: sarajevo }, day(2), { ...day(3), accommodation: mostar }];
  assert.deepEqual([1, 2, 3].map((dayNumber) => where(days, dayNumber)), [43.337, 43.86, 43.86]);
  assert.equal(where([{ ...day(1), accommodation: mostar }], 1), 43.34);
});

test("the next place of a day comes after the hotel of the night before, never after its own", () => {
  const hotel = { id: "hotel", name: "Hotel", type: "hotel", latitude: 43.34, longitude: 17.81 };
  const days = [{ ...day(1, "a"), accommodation: hotel }, { ...day(2, "b"), accommodation: hotel }];

  assert.equal(lastPlaceBefore(days, 1, null).id, "place-a");
  assert.equal(lastPlaceBefore(days, 2, 0).id, "hotel");
  assert.equal(lastPlaceBefore(days, 2, null).id, "place-b");
});

test("a place close to a destination of the trip has the weather of that destination, a far one its own", () => {
  const mostar = { latitude: 43.3436, longitude: 17.8078 };
  const blagaj = { latitude: 43.2561, longitude: 17.8903 };
  const at = (latitude, longitude, destinations = [{ latitude: null, longitude: null }, mostar, blagaj]) => weatherPoint({ latitude, longitude }, destinations);
  assert.deepEqual(at(43.337, 17.815), mostar);
  assert.deepEqual(at(43.257, 17.903), blagaj);
  // Kravica is some 25 km from both.
  assert.deepEqual(at(43.156, 17.608), { latitude: 43.156, longitude: 17.608 });
  assert.deepEqual(at(43.337, 17.815, []), { latitude: 43.337, longitude: 17.815 });
});

test("an item is called by its place, a free one by its own title", () => {
  assert.equal(itemName({ place: place("bridge"), title: null }), "BRIDGE");
  assert.equal(itemName({ place: null, title: "Lunch" }), "Lunch");
});
