import assert from "node:assert/strict";
import test from "node:test";
import { text } from "./i18n.ts";
import { draftFromDestination, holdsDestination, tripChoices } from "./trips.ts";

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
