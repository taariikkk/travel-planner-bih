import assert from "node:assert/strict";
import test from "node:test";
import {
  addDestinationChoice, emptyTripForm, formFromTrip, moveDestinationChoice, plannedDaysRange, searchChoices, searchQueryReady,
  setKnowsDates, tripRequestFromForm, validateTripForm,
} from "./trips.ts";

const TODAY = "2027-05-13";

function choice(id) {
  return { id, slug: `${id}-slug`, name: id.toUpperCase() };
}

function destination(id) {
  return { ...choice(id), type: "grad", region: "Federacija BiH", latitude: 43.3, longitude: 17.8, imageUrl: null, imageAttribution: null };
}

function trip(overrides) {
  return {
    id: "trip", title: "Hercegovina", startDate: "2027-05-12", endDate: "2027-05-14", dayCount: 3, travelers: 4,
    destinations: [], days: [], createdAt: "2027-05-01T10:00:00Z", updatedAt: "2027-05-01T10:00:00Z", ...overrides,
  };
}

function form(overrides) {
  return { ...emptyTripForm(), title: "Hercegovina", ...overrides };
}

function dated(startDate, endDate) {
  return form({ knowsDates: true, startDate, endDate });
}

test("emptyTripForm starts undated for two travellers", () => {
  assert.deepEqual(emptyTripForm(), {
    title: "", knowsDates: false, startDate: "", endDate: "", dayCount: 3, travelers: 2, destinations: [],
  });
});

test("formFromTrip keeps dates and destination order", () => {
  assert.deepEqual(formFromTrip(trip({ destinations: [destination("mostar"), destination("blagaj")] })), {
    title: "Hercegovina", knowsDates: true, startDate: "2027-05-12", endDate: "2027-05-14", dayCount: 3, travelers: 4,
    destinations: [choice("mostar"), choice("blagaj")],
  });
  const undated = formFromTrip(trip({ startDate: null, endDate: null, dayCount: 6 }));
  assert.equal(undated.knowsDates, false);
  assert.equal(undated.dayCount, 6);
  assert.equal(undated.startDate, "");
  assert.equal(undated.endDate, "");
});

test("setKnowsDates converts between dates and a day count", () => {
  const counted = setKnowsDates({ ...dated("2027-05-12", "2027-05-14"), dayCount: 9 }, false);
  assert.equal(counted.knowsDates, false);
  assert.equal(counted.dayCount, 3);

  const withDates = setKnowsDates(form({ dayCount: 4, startDate: "2027-05-12" }), true);
  assert.equal(withDates.knowsDates, true);
  assert.equal(withDates.endDate, "2027-05-15");

  assert.equal(setKnowsDates(form({ dayCount: 4 }), true).endDate, "");
});

test("setKnowsDates keeps the day count when the dates cannot give a valid one", () => {
  const dayCount = 5;
  assert.equal(setKnowsDates({ ...dated("2027-05-12", ""), dayCount }, false).dayCount, 5);
  assert.equal(setKnowsDates({ ...dated("2027-05-12", "2027-05-10"), dayCount }, false).dayCount, 5);
  assert.equal(setKnowsDates({ ...dated("2027-05-12", "2027-06-11"), dayCount }, false).dayCount, 5);
});

test("validateTripForm checks the title", () => {
  assert.deepEqual(validateTripForm(form({ title: "   " }), TODAY), { title: "required" });
  assert.deepEqual(validateTripForm(form({ title: "a".repeat(101) }), TODAY), { title: "tooLong" });
  assert.deepEqual(validateTripForm(form({ title: `  ${"a".repeat(100)}  ` }), TODAY), {});
});

test("validateTripForm checks dates in order", () => {
  const dates = (startDate, endDate) => validateTripForm(dated(startDate, endDate), TODAY).dates;
  assert.equal(dates("2027-05-12", ""), "missing");
  assert.equal(dates("", "2027-05-12"), "missing");
  assert.equal(dates("2027-05-12", "2027-05-11"), "order");
  assert.equal(dates("1999-12-31", "2000-01-02"), "range");
  assert.equal(dates("2032-05-14", "2032-05-14"), "range");
  assert.equal(dates("2032-05-13", "2032-05-13"), undefined);
  assert.equal(dates("2027-05-12", "2027-06-11"), "tooLong");
  assert.equal(dates("2027-05-12", "2027-06-10"), undefined);
  assert.deepEqual(validateTripForm(form({ knowsDates: false }), TODAY), {});
});

test("tripRequestFromForm sends a start date and derived day count", () => {
  const destinations = [choice("mostar"), choice("blagaj")];
  assert.deepEqual(tripRequestFromForm({ ...dated("2027-05-12", "2027-05-14"), title: "  Maj ", dayCount: 9, travelers: 5, destinations }, true), {
    title: "Maj", startDate: "2027-05-12", dayCount: 3, travelers: 5, destinationIds: ["mostar", "blagaj"], removePlannedDays: true,
  });
  assert.deepEqual(tripRequestFromForm(form({ dayCount: 7, startDate: "2027-05-12", endDate: "2027-05-14" }), false), {
    title: "Hercegovina", startDate: null, dayCount: 7, travelers: 2, destinationIds: [], removePlannedDays: false,
  });
});

test("addDestinationChoice ignores duplicates and the limit", () => {
  const list = [choice("a"), choice("b")];
  assert.deepEqual(addDestinationChoice(list, choice("c")), [choice("a"), choice("b"), choice("c")]);
  assert.deepEqual(addDestinationChoice(list, choice("b")), list);
  const full = Array.from({ length: 10 }, (_, index) => choice(`d${index}`));
  assert.deepEqual(addDestinationChoice(full, choice("extra")), full);
});

test("moveDestinationChoice swaps neighbours", () => {
  const list = [choice("a"), choice("b"), choice("c")];
  const ids = (index, offset) => moveDestinationChoice(list, index, offset).map((item) => item.id);
  assert.deepEqual(ids(2, -1), ["a", "c", "b"]);
  assert.deepEqual(ids(0, 1), ["b", "a", "c"]);
  assert.deepEqual(ids(0, -1), ["a", "b", "c"]);
  assert.deepEqual(ids(2, 1), ["a", "b", "c"]);
  assert.deepEqual(list.map((item) => item.id), ["a", "b", "c"]);
});

test("searchQueryReady needs two characters", () => {
  assert.equal(searchQueryReady(" M "), false);
  assert.equal(searchQueryReady("Mo"), true);
});

test("searchChoices drops chosen destinations and keeps five", () => {
  const items = ["a", "b", "c", "d", "e", "f", "g"].map(destination);
  assert.deepEqual(searchChoices(items, [choice("b")]), ["a", "c", "d", "e", "f"].map(choice));
});

test("plannedDaysRange returns the removed days", () => {
  assert.deepEqual(plannedDaysRange(5, 3), { first: 4, last: 5 });
  assert.deepEqual(plannedDaysRange(5, 4), { first: 5, last: 5 });
  assert.equal(plannedDaysRange(5, 5), null);
  assert.equal(plannedDaysRange(3, 5), null);
});
