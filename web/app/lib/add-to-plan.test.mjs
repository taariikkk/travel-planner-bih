import assert from "node:assert/strict";
import test from "node:test";
import { text } from "./i18n.ts";
import { dayChoices, dayOfHash, ITINERARY_LIMITS } from "./itinerary.ts";
import { draftFromDestination, holdsDestination, tripChoices, tripsAhead } from "./trips.ts";

const TODAY = "2027-05-13";
const mostar = { id: "mostar", slug: "mostar", name: "Mostar", suggestedStayMinDays: 1, suggestedStayRecommendedDays: 2 };

function trip(id, startDate, endDate, destinationIds = []) {
  return {
    id, title: id, startDate, endDate, dayCount: 3, travelers: 2, updatedAt: "2027-05-01T10:00:00Z",
    destinations: destinationIds.map((destinationId) => ({ id: destinationId })),
  };
}

test("draftFromDestination names the trip after the destination and suggests its stay", () => {
  assert.deepEqual(draftFromDestination(mostar), {
    title: "Mostar", knowsDates: false, startDate: "", endDate: "", dayCount: 2, travelers: 2,
    destinations: [{ id: "mostar", slug: "mostar", name: "Mostar" }],
  });
});

test("draftFromDestination falls back to the shortest stay and keeps within the trip limits", () => {
  const days = (min, recommended) =>
    draftFromDestination({ ...mostar, suggestedStayMinDays: min, suggestedStayRecommendedDays: recommended }).dayCount;
  assert.equal(days(4, null), 4);
  assert.equal(days(4, undefined), 4);
  assert.equal(days(0, null), 1);
  assert.equal(days(2, 45), 30);
  assert.equal(draftFromDestination({ ...mostar, name: "a".repeat(140) }).title.length, 100);
});

test("tripChoices hides past trips and keeps the order of the trips page", () => {
  const choices = tripChoices([
    trip("past", "2027-04-01", "2027-04-03"),
    trip("undated", null, null),
    trip("later", "2027-06-01", "2027-06-03"),
    trip("current", "2027-05-12", "2027-05-13"),
    trip("sooner", "2027-05-20", "2027-05-22"),
  ], "mostar", TODAY);
  assert.deepEqual(choices.map((choice) => choice.trip.id), ["current", "sooner", "later", "undated"]);
});

test("tripChoices marks trips that hold the destination or have no room", () => {
  const ten = Array.from({ length: 10 }, (_, index) => `d${index}`);
  const choices = tripChoices([
    trip("a", "2027-06-01", "2027-06-02", ["blagaj"]),
    trip("b", "2027-06-02", "2027-06-03", ["blagaj", "mostar"]),
    trip("c", "2027-06-03", "2027-06-04", ten),
    trip("d", "2027-06-04", "2027-06-05", [...ten.slice(1), "mostar"]),
  ], "mostar", TODAY);
  assert.deepEqual(choices.map((choice) => choice.state), ["available", "added", "full", "added"]);
});

test("a place can go to any trip that is not over, whatever destinations it has", () => {
  const ten = Array.from({ length: 10 }, (_, index) => `d${index}`);
  const trips = [trip("past", "2027-04-01", "2027-04-03"), trip("undated", null, null, ten), trip("sooner", "2027-05-20", "2027-05-22", ["jajce"]), trip("current", "2027-05-12", "2027-05-13")];
  assert.deepEqual(tripsAhead(trips, TODAY).map(({ id }) => id), ["current", "sooner", "undated"]);
});

test("dayChoices offers every day, and says where the place already is and which day has no room", () => {
  const day = (dayNumber, ...placeIds) => ({ id: `day${dayNumber}`, dayNumber, date: null, items: placeIds.map((id) => ({ place: id && { id }, title: id ? null : "Lunch" })) });
  const full = Array.from({ length: ITINERARY_LIMITS.itemsPerDay }, (_, index) => `p${index}`);
  const choices = dayChoices({ days: [day(1), day(2, "bridge", null), day(3, "cafe"), day(4, ...full), day(5, ...full.slice(1), "bridge")] }, "bridge");
  assert.deepEqual(choices.map((choice) => [choice.day.dayNumber, choice.count, choice.state]), [
    [1, 0, "available"], [2, 2, "added"], [3, 1, "available"], [4, 15, "full"], [5, 15, "full"],
  ]);
});

test("an address can lead to one day of a trip", () => {
  assert.equal(dayOfHash("#day-2", 3), 2);
  assert.equal(dayOfHash("#day-30", 30), 30);
  // The trip may have become shorter since.
  assert.equal(dayOfHash("#day-4", 3), null);
  for (const hash of ["", "#", "#day-", "#day-0", "#day-02", "#day-1.5", "#day-2-title", "#mjesta"]) assert.equal(dayOfHash(hash, 30), null, hash);
});

test("add to day copy names the place, the trip and the day", () => {
  assert.equal(text.bs.trips.add.dayTitle("Stari most"), "Dodaj „Stari most“ u dan");
  assert.equal(text.en.trips.add.dayTitle("Old Bridge"), "Add “Old Bridge” to a day");
  assert.equal(text.bs.trips.add.dayDone("Hercegovina", 2), "Dodano u „Hercegovina“, dan 2.");
  assert.equal(text.en.trips.add.dayDone("Herzegovina", 2), "Added to “Herzegovina”, day 2.");
});

test("add to plan copy names the destination and the trip", () => {
  assert.equal(text.bs.trips.add.title("Mostar"), "Dodaj „Mostar“ u putovanje");
  assert.equal(text.en.trips.add.title("Mostar"), "Add “Mostar” to a trip");
  assert.equal(text.bs.trips.add.done("Hercegovina"), "Dodano u „Hercegovina“.");
  assert.equal(text.en.trips.add.done("Herzegovina"), "Added to “Herzegovina”.");
  assert.equal(text.bs.trips.add.full(10), "Već ima 10 destinacija");
});

test("the outcome says the destination was added only when the trip holds it", () => {
  assert.equal(holdsDestination(trip("a", null, null, ["blagaj", "mostar"]), "mostar"), true);
  assert.equal(holdsDestination(trip("a", null, null, ["blagaj"]), "mostar"), false);
  assert.equal(text.bs.trips.add.created("Hercegovina"), "Kreirano je putovanje „Hercegovina“.");
  assert.equal(text.en.trips.add.created("Herzegovina"), "The trip “Herzegovina” was created.");
});
