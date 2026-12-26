import assert from "node:assert/strict";
import test from "node:test";
import { formatDayDate, formatTripDates, formatTripDay, text } from "./i18n.ts";
import {
  addDays, dayCountBetween, endDateFor, groupTrips, localToday, maxStartDate, plannedItemsBeyond, tripProblem, tripStatus,
} from "./trips.ts";

const TODAY = "2027-05-13";

function trip(id, startDate, endDate, updatedAt = "2027-05-01T10:00:00Z") {
  return { id, title: id, startDate, endDate, dayCount: 3, travelers: 2, destinations: [], updatedAt };
}

function day(dayNumber, itemCount = 0) {
  const items = Array.from({ length: itemCount }, (_, order) => ({ id: `${dayNumber}-${order}`, order, notes: null, place: null }));
  return { id: `day-${dayNumber}`, dayNumber, date: null, items };
}

test("localToday uses the local date, not UTC", () => {
  const zone = process.env.TZ;
  process.env.TZ = "Pacific/Kiritimati";
  try {
    // 08:00 at UTC+14 is still the previous day in UTC.
    const morning = new Date(2027, 4, 13, 8, 0);
    assert.equal(morning.toISOString().slice(0, 10), "2027-05-12");
    assert.equal(localToday(morning), "2027-05-13");
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test("date arithmetic works across months and leap years", () => {
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(endDateFor("2027-05-30", 4), "2027-06-02");
  assert.equal(dayCountBetween("2027-12-30", "2028-01-02"), 4);
  assert.equal(dayCountBetween("2027-05-12", "2027-05-12"), 1);
});

test("maxStartDate adds five years and clamps a leap day", () => {
  assert.equal(maxStartDate("2027-05-13"), "2032-05-13");
  assert.equal(maxStartDate("2028-02-29"), "2033-02-28");
});

test("tripStatus uses inclusive bounds", () => {
  const status = (startDate, endDate) => tripStatus({ startDate, endDate }, TODAY);
  assert.equal(status("2027-05-12", "2027-05-14"), "current");
  assert.equal(status("2027-05-13", "2027-05-13"), "current");
  assert.equal(status("2027-05-11", "2027-05-13"), "current");
  assert.equal(status("2027-05-14", "2027-05-16"), "upcoming");
  assert.equal(status("2027-05-10", "2027-05-12"), "past");
  assert.equal(status(null, null), "undated");
});

test("groupTrips orders groups and trips", () => {
  const groups = groupTrips([
    trip("undated-old", null, null, "2027-05-01T10:00:00Z"),
    trip("past", "2027-04-01", "2027-04-03"),
    trip("later", "2027-05-20", "2027-05-22"),
    trip("undated-new", null, null, "2027-05-03T10:00:00Z"),
    trip("sooner", "2027-05-15", "2027-05-17"),
  ], TODAY);
  assert.deepEqual(groups.map((group) => [group.status, group.trips.map((item) => item.id)]), [
    ["upcoming", ["sooner", "later"]],
    ["undated", ["undated-new", "undated-old"]],
    ["past", ["past"]],
  ]);
});

test("groupTrips also groups the budgets of trips", () => {
  const budget = { tripId: "a", title: "a", startDate: null, endDate: null, dayCount: 3, plannedKm: null, totalKm: 12.4, updatedAt: "2027-05-01T10:00:00Z" };
  assert.deepEqual(groupTrips([budget], TODAY), [{ status: "undated", trips: [budget] }]);
});

test("groupTrips puts trips under way first and the latest past trip on top", () => {
  const groups = groupTrips([
    trip("past-old", "2027-01-01", "2027-01-03"),
    trip("past-new", "2027-04-01", "2027-04-03"),
    trip("current-late", "2027-05-13", "2027-05-15"),
    trip("current-early", "2027-05-11", "2027-05-13"),
  ], TODAY);
  assert.deepEqual(groups.map((group) => [group.status, group.trips.map((item) => item.id)]), [
    ["current", ["current-early", "current-late"]],
    ["past", ["past-new", "past-old"]],
  ]);
});

test("plannedItemsBeyond counts items on removed days", () => {
  const planned = { days: [day(1), day(2, 1), day(3), day(4), day(5, 2)] };
  assert.equal(plannedItemsBeyond(planned, 4), 2);
  assert.equal(plannedItemsBeyond(planned, 5), 0);
  assert.equal(plannedItemsBeyond(planned, 1), 3);
});

test("tripProblem maps 404 to not-found", () => {
  assert.deepEqual(tripProblem(404, { message: "Trip was not found." }), { kind: "not-found" });
  assert.deepEqual(tripProblem(404, null), { kind: "not-found" });
});

test("tripProblem tells an unusable destination from a missing trip", () => {
  assert.deepEqual(tripProblem(404, { message: "Destination was not found.", code: "destination-not-found" }), { kind: "destination-not-found" });
});

test("tripProblem maps 401 and 403 to session", () => {
  assert.deepEqual(tripProblem(401, null), { kind: "session" });
  assert.deepEqual(tripProblem(403, null), { kind: "session" });
});

test("tripProblem maps 400 to invalid", () => {
  assert.deepEqual(tripProblem(400, { message: "Title is required." }), { kind: "invalid" });
});

test("tripProblem reads 409 codes", () => {
  assert.deepEqual(tripProblem(409, { code: "planned-days", itemCount: 3 }), { kind: "planned-days", itemCount: 3 });
  assert.deepEqual(tripProblem(409, { code: "trip-limit" }), { kind: "trip-limit" });
  assert.deepEqual(tripProblem(409, { code: "destination-limit" }), { kind: "destination-limit" });
});

test("tripProblem tells apart what changed under an itinerary", () => {
  for (const code of ["day-not-found", "item-not-found", "place-not-found", "accommodation-not-found"]) {
    assert.deepEqual(tripProblem(404, { code }), { kind: code });
  }
  for (const code of ["item-limit", "stale-itinerary"]) assert.deepEqual(tripProblem(409, { code }), { kind: code });
  // A code only counts with its own status.
  assert.deepEqual(tripProblem(404, { code: "stale-itinerary" }), { kind: "not-found" });
  assert.deepEqual(tripProblem(409, { code: "item-not-found" }), { kind: "unknown" });
});

test("tripProblem tells apart what changed under a budget", () => {
  assert.deepEqual(tripProblem(404, { code: "expense-not-found" }), { kind: "expense-not-found" });
  assert.deepEqual(tripProblem(409, { code: "expense-limit" }), { kind: "expense-limit" });
});

test("tripProblem falls back to unknown", () => {
  assert.deepEqual(tripProblem(500, { code: "trip-limit" }), { kind: "unknown" });
  for (const body of [{ code: "other" }, { code: "planned-days", itemCount: "3" }, { code: "planned-days", itemCount: 0 }, { code: "planned-days", itemCount: 1.5 }, null, "text"]) {
    assert.deepEqual(tripProblem(409, body), { kind: "unknown" }, JSON.stringify(body));
  }
});

test("formatTripDates covers ranges and undated trips", () => {
  const cases = [
    ["2027-05-12", "2027-05-14", 3, "12.–14. maj 2027", "May 12–14, 2027"],
    ["2027-05-30", "2027-06-02", 4, "30. maj – 2. jun 2027", "May 30 – June 2, 2027"],
    ["2027-12-30", "2028-01-02", 4, "30. decembar 2027 – 2. januar 2028", "December 30, 2027 – January 2, 2028"],
    ["2027-05-12", "2027-05-12", 1, "12. maj 2027", "May 12, 2027"],
    [null, null, 3, "3 dana · bez datuma", "3 days · no dates"],
    [null, null, 1, "1 dan · bez datuma", "1 day · no dates"],
    [null, null, 21, "21 dan · bez datuma", "21 days · no dates"],
  ];
  for (const [start, end, dayCount, bs, en] of cases) {
    assert.equal(formatTripDates(start, end, dayCount, "bs"), bs);
    assert.equal(formatTripDates(start, end, dayCount, "en"), en);
  }
});

test("formatTripDay names the weekday", () => {
  assert.equal(formatTripDay(1, "2027-05-14", "bs"), "Dan 1 · pet, 14. maj");
  assert.equal(formatTripDay(1, "2027-05-14", "en"), "Day 1 · Fri, May 14");
  assert.equal(formatTripDay(2, null, "bs"), "Dan 2");
  assert.equal(formatTripDay(2, null, "en"), "Day 2");
});

test("trips copy counts travellers and planned days", () => {
  assert.equal(text.bs.trips.travelers(2), "2 putnika");
  assert.equal(text.bs.trips.travelers(1), "1 putnik");
  assert.equal(text.en.trips.travelers(1), "1 traveller");
  assert.equal(text.en.trips.travelers(2), "2 travellers");
  assert.equal(text.bs.trips.form.plannedDays.warning(4, 5, 3), "Dani 4–5 imaju 3 stavke koje će biti obrisane.");
  assert.equal(text.bs.trips.form.plannedDays.warning(5, 5, 1), "Dan 5 ima 1 stavku koja će biti obrisana.");
  assert.equal(text.en.trips.form.plannedDays.warning(4, 5, 3), "Days 4–5 have 3 items that will be deleted.");
  assert.equal(text.en.trips.form.plannedDays.warning(5, 5, 1), "Day 5 has 1 item that will be deleted.");
});

test("formatDayDate is the date alone, for the strip of days", () => {
  assert.equal(formatDayDate("2027-05-14", "bs"), "pet 14. 5.");
  assert.equal(formatDayDate("2027-05-14", "en"), "Fri May 14");
});
