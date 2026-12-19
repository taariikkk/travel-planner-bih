import assert from "node:assert/strict";
import test from "node:test";
import { arrivalFacts } from "../destinations/[slug]/destination-statistics.ts";
import { text } from "./i18n.ts";

const phrases = { bs: text.bs.destinationPage.arrival, en: text.en.destinationPage.arrival };

test("arrivalFacts writes the arrival facts as finished Bosnian phrases", () => {
  assert.deepEqual(arrivalFacts({ elevationMeters: 1271, population: 31433, distanceFromSarajevoKm: 205.4 }, "bs", phrases.bs), {
    elevation: "1.271 m nad morem",
    population: "31.433 stanovnika",
    distance: "205 km od Sarajeva zračnom linijom",
  });
});

test("arrivalFacts writes the arrival facts as finished English phrases", () => {
  assert.deepEqual(arrivalFacts({ elevationMeters: 1271, population: 31433, distanceFromSarajevoKm: 205.4 }, "en", phrases.en), {
    elevation: "1,271 m above sea level",
    population: "31,433 residents",
    distance: "205 km from Sarajevo as the crow flies",
  });
});

test("arrivalFacts uses plurals, one decimal below 10 km and null for missing facts", () => {
  assert.equal(arrivalFacts({ population: 21, elevationMeters: null, distanceFromSarajevoKm: null }, "bs", phrases.bs).population, "21 stanovnik");
  assert.equal(arrivalFacts({ population: 1, elevationMeters: null, distanceFromSarajevoKm: null }, "en", phrases.en).population, "1 resident");
  assert.equal(arrivalFacts({ population: null, elevationMeters: 518, distanceFromSarajevoKm: 7.44 }, "bs", phrases.bs).distance, "7,4 km od Sarajeva zračnom linijom");
  assert.equal(arrivalFacts({ population: null, elevationMeters: 518, distanceFromSarajevoKm: 7.44 }, "bs", phrases.bs).elevation, "518 m nad morem");
  assert.deepEqual(arrivalFacts({ population: null, elevationMeters: null, distanceFromSarajevoKm: null }, "bs", phrases.bs),
    { elevation: null, population: null, distance: null });
});
