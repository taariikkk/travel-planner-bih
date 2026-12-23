import assert from "node:assert/strict";
import test from "node:test";
import { text } from "./i18n.ts";
import {
  addDestinationChoice, emptyTripForm, focusAfterRemoval, formFromTrip, moveDestinationChoice, onlyChosenFound, removedDays, saveTripEdit,
  searchChoices, searchQueryReady, setKnowsDates, tripRequestFromForm, validateTripForm,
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

test("onlyChosenFound tells a destination already on the trip from one that does not exist", () => {
  assert.equal(onlyChosenFound([destination("a")], [choice("a"), choice("b")]), true);
  assert.equal(onlyChosenFound([destination("a"), destination("c")], [choice("a")]), false);
  assert.equal(onlyChosenFound([], [choice("a")]), false);
});

test("focusAfterRemoval keeps the place in the list, then the new last stop, then none", () => {
  const list = [choice("a"), choice("b"), choice("c")];
  assert.equal(focusAfterRemoval(list, 0), "b");
  assert.equal(focusAfterRemoval(list, 1), "c");
  assert.equal(focusAfterRemoval(list, 2), "b");
  assert.equal(focusAfterRemoval([choice("a")], 0), null);
});

test("destination changes are announced with the new position", () => {
  assert.equal(text.bs.trips.form.destinationAdded("Mostar", 2, 3), "Dodano: Mostar, 2. od 3.");
  assert.equal(text.bs.trips.form.destinationMoved("Mostar", 1, 3), "Pomjereno: Mostar, 1. od 3.");
  assert.equal(text.en.trips.form.destinationMoved("Mostar", 1, 3), "Moved: Mostar, 1 of 3.");
  assert.equal(text.en.trips.form.destinationRemoved("Mostar"), "Removed: Mostar.");
});

/** A trip of `itemCounts.length` days with that many itinerary items on each. */
function planned(...itemCounts) {
  return trip({
    dayCount: itemCounts.length,
    days: itemCounts.map((count, index) => ({
      id: `day-${index + 1}`, dayNumber: index + 1, date: null, items: Array.from({ length: count }, (_, order) => ({ id: `${index}-${order}`, order })),
    })),
  });
}

test("removedDays names the days and items a shorter trip drops", () => {
  assert.deepEqual(removedDays(planned(1, 0, 0, 2, 1), 3), { first: 4, last: 5, itemCount: 3 });
  assert.deepEqual(removedDays(planned(1, 0, 0, 2, 1), 4), { first: 5, last: 5, itemCount: 1 });
  assert.equal(removedDays(planned(1, 1, 0), 2), null);
  assert.equal(removedDays(planned(1, 1), 2), null);
  assert.equal(removedDays(planned(1, 1), 5), null);
});

/** Stands in for the API: refuses to drop planned days unless told to, like TripService.UpdateAsync. */
function server(stored) {
  const saved = [];
  return {
    stored, saved,
    async save(request) {
      const days = removedDays(this.stored, request.dayCount);
      if (days && !request.removePlannedDays) return { kind: "planned-days", itemCount: days.itemCount };
      saved.push(request);
      return null;
    },
    async reload() {
      return { ok: true, data: this.stored };
    },
  };
}

const REQUEST = { title: "Hercegovina", startDate: null, dayCount: 3, travelers: 2, destinationIds: [], removePlannedDays: false };

test("saveTripEdit saves at once when no planned day is lost", async () => {
  const api = server(planned(1, 1, 1, 0));
  assert.equal(await saveTripEdit(REQUEST, null, api), null);
  assert.deepEqual(api.saved, [REQUEST]);
});

test("saveTripEdit warns with the days of the trip as it is stored now", async () => {
  // This page still shows three days; another tab made it seven.
  const api = server(planned(1, 1, 1, 0, 0, 2, 2));
  assert.deepEqual(await saveTripEdit(REQUEST, null, api), { kind: "removed-days", days: { first: 4, last: 7, itemCount: 4 } });
  assert.deepEqual(api.saved, []);
});

test("saveTripEdit deletes planned days only after they were confirmed", async () => {
  const api = server(planned(1, 1, 1, 0, 2));
  const { days } = await saveTripEdit(REQUEST, null, api);
  assert.equal(await saveTripEdit(REQUEST, days, api), null);
  assert.deepEqual(api.saved, [{ ...REQUEST, removePlannedDays: true }]);
});

test("saveTripEdit asks again when the trip grew after the warning", async () => {
  const api = server(planned(1, 1, 1, 0, 2));
  const { days } = await saveTripEdit(REQUEST, null, api);
  api.stored = planned(1, 1, 1, 0, 2, 0, 3);
  assert.deepEqual(await saveTripEdit(REQUEST, days, api), { kind: "removed-days", days: { first: 4, last: 7, itemCount: 5 } });
  assert.deepEqual(api.saved, []);
});

test("saveTripEdit keeps the deletion off when the confirmed items are already gone", async () => {
  const api = server(planned(1, 1, 1, 0));
  assert.equal(await saveTripEdit(REQUEST, { first: 4, last: 4, itemCount: 2 }, api), null);
  assert.deepEqual(api.saved, [REQUEST]);
});

test("saveTripEdit passes on why the trip could not be saved or read", async () => {
  const api = server(planned(1, 1, 1, 2));
  const gone = { ...api, reload: async () => ({ ok: false, problem: { kind: "not-found" } }) };
  assert.deepEqual(await saveTripEdit(REQUEST, null, gone), { kind: "not-found" });
  assert.deepEqual(await saveTripEdit(REQUEST, { first: 4, last: 4, itemCount: 2 }, gone), { kind: "not-found" });
  assert.deepEqual(await saveTripEdit(REQUEST, null, { ...api, save: async () => ({ kind: "session" }) }), { kind: "session" });
  assert.deepEqual(api.saved, []);
});
