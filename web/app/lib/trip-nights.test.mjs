import assert from "node:assert/strict";
import test from "node:test";
import { firstNightFor, nightsAhead, nightsAround, otherStays, planStay, stayChange } from "./trip-nights.ts";

const stay = (id) => ({ id, name: `Hotel ${id}`, type: "hotel", latitude: 43.8, longitude: 18.4 });
/** One night a day: the id of the hotel, or null. */
const nights = (...ids) => ids.map((id, index) => ({ dayNumber: index + 1, accommodation: id && stay(id) }));
const trip = (days, destinations = 1) => ({ days, destinations: Array.from({ length: destinations }, (_, index) => ({ id: `d${index}` })) });
const asText = (change) => change.map(({ dayNumber, accommodation }) => `${dayNumber}:${accommodation?.id ?? "-"}`).join(" ");

test("a day starts where the night before it was spent, and the first one nowhere", () => {
  const days = nights("a", null, "b");
  const around = (dayNumber) => { const { from, to } = nightsAround(days, dayNumber); return [from?.id ?? null, to?.id ?? null]; };

  assert.deepEqual([1, 2, 3].map(around), [[null, "a"], ["a", null], [null, "b"]]);
});

test("another hotel is offered for the rest of the stay it replaces", () => {
  const days = nights("a", "a", "a", "b", "a");

  assert.deepEqual([1, 2, 3, 4, 5].map((first) => nightsAhead(trip(days, 3), first)), [3, 2, 1, 1, 1]);
});

test("free nights are offered together, up to the last day and the next hotel", () => {
  assert.deepEqual([1, 2, 4, 5].map((first) => nightsAhead(trip(nights(null, null, null, null, null)), first)), [4, 3, 1, 1]);
  assert.equal(nightsAhead(trip(nights(null, null, "a", null)), 1), 2);
  assert.equal(nightsAhead(trip(nights(null)), 1), 1);
  assert.equal(nightsAhead(trip(nights(null, null, null), 0), 1), 2);
});

test("on a trip to several destinations free nights are taken one by one", () => {
  assert.equal(nightsAhead(trip(nights(null, null, null, null), 2), 1), 1);
});

test("a stay goes to the nights it was chosen for", () => {
  assert.equal(asText(stayChange(nights(null, null, "b"), 1, 2, stay("a"))), "1:a 2:a");
  assert.equal(asText(stayChange(nights("a", "a", "b"), 2, 2, stay("c"))), "2:c 3:c");
  assert.equal(asText(stayChange(nights("a", "a", "b"), 2, 2, null)), "2:- 3:-");
  // A trip that got shorter meanwhile has fewer nights to give.
  assert.equal(asText(stayChange(nights(null, null), 2, 5, stay("a"))), "2:a");
});

test("the same hotel for fewer nights gives the others back", () => {
  const days = nights("a", "a", "a", "a", "b", "a");

  assert.equal(asText(stayChange(days, 1, 2, stay("a"))), "1:a 2:a 3:- 4:-");
  assert.equal(asText(stayChange(days, 1, 4, stay("a"))), "1:a 2:a 3:a 4:a");
  // Another one leaves them where they were.
  assert.equal(asText(stayChange(days, 1, 2, stay("c"))), "1:c 2:c");
});

test("nights that already have another hotel are named before they are replaced", () => {
  const days = nights("a", "a", "b", null, "c");

  assert.deepEqual(otherStays(days, 1, 5, "a"), [3, 5]);
  assert.deepEqual(otherStays(days, 1, 2, "a"), []);
  assert.deepEqual(otherStays(days, 1, 2, null), [1, 2]);
});

test("a stay starts where it already is in the plan, else on the first free night", () => {
  assert.equal(firstNightFor(nights("a", null, "b", "b"), "b"), 3);
  assert.equal(firstNightFor(nights("a", null, "b", null), "c"), 2);
  assert.equal(firstNightFor(nights("a", "b"), "c"), 1);
});

test("a form that sends its nights again first puts back what its last try changed", () => {
  const before = nights("b", null, "c", null);

  assert.equal(asText(planStay(before, stay("a"), { first: 1, count: 3 }, null)), "1:a 2:a 3:a");
  // Fewer nights, a later start, and none at all.
  assert.equal(asText(planStay(before, stay("a"), { first: 1, count: 1 }, { first: 1, count: 3 })), "1:a 2:- 3:c");
  assert.equal(asText(planStay(before, stay("a"), { first: 3, count: 2 }, { first: 1, count: 2 })), "1:b 2:- 3:a 4:a");
  assert.equal(asText(planStay(before, stay("a"), null, { first: 1, count: 2 })), "1:b 2:-");
  assert.deepEqual(planStay(before, stay("a"), null, null), []);
});
