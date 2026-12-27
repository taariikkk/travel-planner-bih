import assert from "node:assert/strict";
import test from "node:test";
import { busyDates, choiceDays, clampDate, isRange, monthGrid, monthOf, moveDay, pickDay, previewRange, shiftMonth } from "./calendar.ts";
import { formatMonth, weekdaysFromMonday } from "./i18n.ts";
import { draftFromSearch, maxStartDate, TRIP_LIMITS, validateTripForm } from "./trips.ts";

const bounds = { first: "2026-12-26", last: maxStartDate("2026-12-26"), days: TRIP_LIMITS.days };

test("a month starts under its weekday, with Monday first", () => {
  // January 1, 2027 is a Friday.
  const january = monthGrid(2027, 1);
  assert.equal(january.lead, 4);
  assert.equal(january.dates.length, 31);
  assert.deepEqual([january.dates[0], january.dates[30]], ["2027-01-01", "2027-01-31"]);
  // February 1, 2027 is a Monday and August 1, 2027 is a Sunday.
  assert.equal(monthGrid(2027, 2).lead, 0);
  assert.equal(monthGrid(2027, 8).lead, 6);
});

test("February has 29 days only in a leap year", () => {
  assert.equal(monthGrid(2027, 2).dates.length, 28);
  assert.equal(monthGrid(2028, 2).dates.at(-1), "2028-02-29");
});

test("months go on over the new year", () => {
  assert.deepEqual(monthOf("2026-12-26"), { year: 2026, month: 12 });
  assert.deepEqual(shiftMonth({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftMonth({ year: 2027, month: 1 }, -1), { year: 2026, month: 12 });
  assert.deepEqual(shiftMonth({ year: 2026, month: 12 }, 13), { year: 2028, month: 1 });
});

test("the first click is the departure, the second the return", () => {
  const start = pickDay(null, "2027-01-08", bounds);
  assert.deepEqual(start, { start: "2027-01-08", end: null });
  assert.deepEqual(pickDay(start, "2027-01-11", bounds), { start: "2027-01-08", end: "2027-01-11" });
  // The same day twice is a trip of one day.
  assert.deepEqual(pickDay(start, "2027-01-08", bounds), { start: "2027-01-08", end: "2027-01-08" });
});

test("a click before the departure, or after both are chosen, starts again", () => {
  assert.deepEqual(pickDay({ start: "2027-01-08", end: null }, "2027-01-05", bounds), { start: "2027-01-05", end: null });
  assert.deepEqual(pickDay({ start: "2027-01-08", end: "2027-01-11" }, "2027-01-09", bounds), { start: "2027-01-09", end: null });
});

test("a trip has 30 days at most, also over the new year", () => {
  const start = { start: "2026-12-26", end: null };
  assert.equal(pickDay(start, "2027-01-24", bounds).end, "2027-01-24");
  assert.equal(pickDay(start, "2027-03-01", bounds).end, "2027-01-24");
});

test("past days and days too far ahead cannot be chosen", () => {
  const chosen = { start: "2027-01-08", end: null };
  assert.equal(pickDay(chosen, "2026-12-25", bounds), chosen);
  assert.equal(pickDay(null, "2031-12-27", bounds), null);
  // The last departure still has its days after it, as in the trip form.
  assert.deepEqual(pickDay({ start: "2031-12-26", end: null }, "2031-12-28", bounds), { start: "2031-12-26", end: "2031-12-28" });
  assert.deepEqual(pickDay(null, "2031-12-26", bounds), { start: "2031-12-26", end: null });
});

test("the day under the pointer shows the trip it would make", () => {
  const chosen = { start: "2027-01-08", end: null };
  assert.deepEqual(previewRange(chosen, "2027-01-10", bounds), { start: "2027-01-08", end: "2027-01-10" });
  assert.deepEqual(previewRange(chosen, "2027-01-02", bounds), { start: "2027-01-08", end: "2027-01-08" });
  assert.deepEqual(previewRange(chosen, null, bounds), { start: "2027-01-08", end: "2027-01-08" });
  assert.equal(previewRange(chosen, "2027-06-01", bounds).end, "2027-02-06");
  assert.deepEqual(previewRange({ start: "2027-01-08", end: "2027-01-09" }, "2027-01-20", bounds), { start: "2027-01-08", end: "2027-01-09" });
  assert.equal(previewRange(null, "2027-01-20", bounds), null);
});

test("arrows move by a day and a week, Home and End inside the week, PageUp and PageDown by a month", () => {
  const from = (key) => moveDay("2027-01-06", key, bounds);
  assert.equal(from("ArrowLeft"), "2027-01-05");
  assert.equal(from("ArrowRight"), "2027-01-07");
  assert.equal(from("ArrowUp"), "2026-12-30");
  assert.equal(from("ArrowDown"), "2027-01-13");
  assert.equal(from("Home"), "2027-01-04");
  assert.equal(from("End"), "2027-01-10");
  assert.equal(from("PageDown"), "2027-02-06");
  assert.equal(from("Enter"), null);
});

test("a month without that day ends on its last one", () => {
  assert.equal(moveDay("2027-01-31", "PageDown", bounds), "2027-02-28");
  assert.equal(moveDay("2028-01-31", "PageDown", bounds), "2028-02-29");
});

test("moving stops at the first and the last day", () => {
  assert.equal(moveDay("2026-12-26", "ArrowLeft", bounds), "2026-12-26");
  assert.equal(moveDay("2027-01-02", "PageUp", bounds), "2026-12-26");
  assert.equal(moveDay("2026-12-26", "Home", bounds), "2026-12-26");
  assert.equal(clampDate("2040-01-01", bounds), "2031-12-26");
});

test("days of other trips are marked, trips without dates are not", () => {
  const busy = busyDates([
    { startDate: "2026-12-30", endDate: "2027-01-02" },
    { startDate: null, endDate: null },
  ]);
  assert.deepEqual([...busy], ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
});

test("a choice knows how many days it has", () => {
  assert.equal(choiceDays(null), 0);
  assert.equal(choiceDays({ dayCount: 5 }), 5);
  assert.equal(choiceDays({ start: "2027-01-08", end: null }), 1);
  assert.equal(choiceDays({ start: "2026-12-30", end: "2027-01-02" }), 4);
  assert.ok(isRange({ start: "2027-01-08", end: null }));
  assert.ok(!isRange({ dayCount: 5 }) && !isRange(null));
});

test("months and weekdays are named in both languages, the week from Monday", () => {
  assert.equal(formatMonth({ year: 2027, month: 1 }, "bs"), "januar 2027");
  assert.equal(formatMonth({ year: 2026, month: 12 }, "en"), "December 2026");
  assert.deepEqual(weekdaysFromMonday("bs"), ["pon", "uto", "sri", "čet", "pet", "sub", "ned"]);
  assert.deepEqual([weekdaysFromMonday("en")[0], weekdaysFromMonday("en")[6]], ["Mon", "Sun"]);
});

test("a search with dates fills in the trip form", () => {
  const mostar = { id: "m", slug: "mostar", name: "Mostar", type: "city" };
  const dated = draftFromSearch(mostar, { start: "2027-01-08", end: "2027-01-11" });
  assert.deepEqual(dated, {
    title: "Mostar", knowsDates: true, startDate: "2027-01-08", endDate: "2027-01-11", dayCount: 4, travelers: 2,
    destinations: [{ id: "m", slug: "mostar", name: "Mostar" }],
  });
  assert.deepEqual(validateTripForm(dated, "2026-12-26"), {});
});

test("a departure alone is a trip of one day", () => {
  const { startDate, endDate, dayCount } = draftFromSearch({ id: "m", slug: "mostar", name: "Mostar" }, { start: "2027-01-08", end: null });
  assert.deepEqual([startDate, endDate, dayCount], ["2027-01-08", "2027-01-08", 1]);
});

test("a search without dates keeps the length", () => {
  const draft = draftFromSearch({ id: "m", slug: "mostar", name: "a".repeat(140) }, { dayCount: 6 });
  assert.deepEqual([draft.knowsDates, draft.startDate, draft.endDate, draft.dayCount], [false, "", "", 6]);
  assert.equal(draft.title.length, TRIP_LIMITS.titleLength);
  assert.equal(draftFromSearch({ id: "m", slug: "mostar", name: "Mostar" }, null).dayCount, 3);
});
