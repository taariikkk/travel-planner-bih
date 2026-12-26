import assert from "node:assert/strict";
import test from "node:test";
import { BUDGET_LIMITS } from "./budget.ts";
import { formatAmount, formatKm, text } from "./i18n.ts";
import { STAY_LIMITS, stayCost, stayDescription, suggestNights, suggestRooms } from "./stay-cost.ts";
import { TRIP_LIMITS } from "./trips.ts";

const describe = (name, parts) => stayDescription(name, parts, BUDGET_LIMITS.descriptionLength);
const trip = (dayCount, ...destinationIds) => ({ dayCount, destinations: destinationIds.map((id) => ({ id })) });

test("a trip to one destination sleeps there every night but the last day's", () => {
  assert.equal(suggestNights(trip(4, "sarajevo"), "sarajevo"), 3);
  assert.equal(suggestNights(trip(2, "sarajevo"), "sarajevo"), 1);
  // A day trip that looks at accommodation wants at least one night.
  assert.equal(suggestNights(trip(1, "sarajevo"), "sarajevo"), 1);
  // Nothing else to share the nights with.
  assert.equal(suggestNights(trip(4), "sarajevo"), 3);
});

test("with another destination on the trip nobody knows how the nights are split", () => {
  assert.equal(suggestNights(trip(7, "sarajevo", "mostar"), "sarajevo"), 1);
  assert.equal(suggestNights(trip(7, "mostar"), "sarajevo"), 1);
});

test("a room is for two", () => {
  assert.deepEqual([1, 2, 3, 4, 20].map(suggestRooms), [1, 1, 2, 2, 10]);
});

test("the limits leave room for the longest trip and for a room each", () => {
  assert.ok(STAY_LIMITS.nights >= suggestNights(trip(TRIP_LIMITS.days, "sarajevo"), "sarajevo"));
  assert.ok(STAY_LIMITS.rooms >= TRIP_LIMITS.travelers);
});

test("the cost is the range of a night times nights and rooms, and the middle of it is suggested", () => {
  assert.deepEqual(stayCost({ minKm: 53, maxKm: 184 }, 3, 1), { minKm: 159, maxKm: 552, suggestedKm: 355.5 });
  assert.deepEqual(stayCost({ minKm: 53, maxKm: 184 }, 3, 2), { minKm: 318, maxKm: 1104, suggestedKm: 711 });
  assert.deepEqual(stayCost({ minKm: 100, maxKm: 100 }, 2, 1), { minKm: 200, maxKm: 200, suggestedKm: 200 });
});

test("the cost is whole fening, the most the API takes", () => {
  assert.deepEqual(stayCost({ minKm: 0.1, maxKm: 0.2 }, 3, 1), { minKm: 0.3, maxKm: 0.6, suggestedKm: 0.45 });
  assert.equal(stayCost({ minKm: 50.01, maxKm: 50.02 }, 1, 1).suggestedKm, 50.02);
});

test("the description says where and for how long", () => {
  assert.equal(describe("Hotel Story", ["3 noći"]), "Hotel Story, 3 noći");
  assert.equal(describe("Hotel Story", ["3 noći", "2 sobe"]), "Hotel Story, 3 noći, 2 sobe");
});

test("a name that is too long gives way to the nights, not the other way round", () => {
  const description = describe("Hotel ".repeat(30), ["3 noći"]);
  assert.equal(description.length, BUDGET_LIMITS.descriptionLength);
  assert.match(description, /^Hotel Hotel .*\S…, 3 noći$/);
  const exact = "a".repeat(BUDGET_LIMITS.descriptionLength - ", 3 noći".length);
  assert.equal(describe(exact, ["3 noći"]), `${exact}, 3 noći`);
  // A character outside the basic plane is two units long, and half of one is not a character.
  assert.ok(describe("🏨".repeat(80), ["3 noći"]).isWellFormed());
});

test("the calculation counts nights and rooms the way the language does", () => {
  const { bs, en } = { bs: text.bs.destinationPage.stays.budget, en: text.en.destinationPage.stays.budget };
  assert.deepEqual([1, 3, 5, 21, 22].map(bs.nightCount), ["1 noć", "3 noći", "5 noći", "21 noć", "22 noći"]);
  assert.deepEqual([1, 2, 5, 11].map(bs.roomCount), ["1 soba", "2 sobe", "5 soba", "11 soba"]);
  assert.deepEqual([1, 3].map(en.nightCount), ["1 night", "3 nights"]);
  assert.deepEqual([1, 2].map(en.roomCount), ["1 room", "2 rooms"]);
  assert.equal(bs.between(formatAmount(159, "bs"), formatKm(552, "bs")), "između 159 i 552 KM");
  assert.equal(en.between(formatAmount(159, "en"), formatKm(1104, "en")), "between 159 and 1,104 BAM");
});

test("the dialog and its outcome name the object, the trip and the amount", () => {
  assert.equal(text.bs.destinationPage.stays.budget.title("Hotel Story"), "Upiši „Hotel Story“ u budžet");
  assert.equal(text.en.destinationPage.stays.budget.title("Hotel Story"), "Add “Hotel Story” to a budget");
  assert.equal(text.bs.destinationPage.stays.budget.done("Vikend", "355,50 KM"), "Upisano u budžet za „Vikend“: 355,50 KM.");
  assert.equal(text.en.destinationPage.stays.budget.done("Weekend", "355.50 BAM"), "Added to the budget of “Weekend”: 355.50 BAM.");
});
