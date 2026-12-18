import assert from "node:assert/strict";
import test from "node:test";
import { clampDays, dayFraction, mapPins, PREFERENCE_STEPS, summarizePreferences } from "./recommendation-flow.ts";

const copy = {
  interestOptions: [["historija", "Historija"], ["priroda", "Priroda"], ["rijeka", "Rijeka"], ["hrana", "Hrana"]],
  budgets: [["budget", "Niži"], ["standard", "Srednji"]],
  seasons: [["summer", "Ljeto"], ["winter", "Zima"]],
  noInterests: "Bez interesovanja",
  budgetLabel: (label) => `${label} budžet`,
  daysLabel: (count) => `${count} dana`,
};

test("walks through interests, budget, days and season in that order", () => {
  assert.deepEqual(PREFERENCE_STEPS, ["interests", "budget", "days", "season"]);
});

test("keeps the trip length a whole number of days between 1 and 14", () => {
  assert.equal(clampDays(0), 1);
  assert.equal(clampDays(20), 14);
  assert.equal(clampDays(3.6), 4);
  assert.equal(clampDays(Number.NaN), 3);
});

test("places a trip length along the slider track", () => {
  assert.equal(dayFraction(1), 0);
  assert.equal(dayFraction(14), 1);
  assert.equal(dayFraction(7), 6 / 13);
});

test("summarises the choices as one chip per step, interests in the order they are offered", () => {
  const preferences = { interests: ["rijeka", "priroda"], budgetTier: "standard", travelDays: 3, season: "summer" };
  assert.deepEqual(summarizePreferences(preferences, copy), [
    { step: "interests", label: "Priroda, Rijeka" },
    { step: "budget", label: "Srednji budžet" },
    { step: "days", label: "3 dana" },
    { step: "season", label: "Ljeto" },
  ]);
});

test("shortens a long list of interests and names an empty one", () => {
  const many = { interests: ["hrana", "rijeka", "priroda", "historija"], budgetTier: "budget", travelDays: 1, season: "winter" };
  assert.equal(summarizePreferences(many, copy)[0].label, "Historija, Priroda +2");
  const none = { ...many, interests: [] };
  assert.equal(summarizePreferences(none, copy)[0].label, "Bez interesovanja");
});

test("pins only the recommendations with a known location and keeps their rank", () => {
  const project = (latitude, longitude) => (latitude === null || longitude === null ? null : [longitude * 10, latitude * 10]);
  const recommendations = [
    { id: "a", latitude: 43.3, longitude: 17.8 },
    { id: "b", latitude: null, longitude: null },
    { id: "c", latitude: 44.3, longitude: 17.2 },
  ];
  assert.deepEqual(mapPins(recommendations, project), [
    { id: "a", rank: 1, point: [178, 433] },
    { id: "c", rank: 3, point: [172, 443] },
  ]);
});
