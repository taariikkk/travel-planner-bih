import assert from "node:assert/strict";
import test from "node:test";
import { formatDate, formatEurRange, pluralBs, text } from "./i18n.ts";

test("picks the Bosnian plural form from the last digits", () => {
  const form = (count) => pluralBs(count, "one", "few", "many");
  for (const count of [1, 21]) assert.equal(form(count), "one", `${count}`);
  for (const count of [2, 3, 4, 22]) assert.equal(form(count), "few", `${count}`);
  for (const count of [0, 5, 11, 12, 14, 20]) assert.equal(form(count), "many", `${count}`);
});

test("counts explore results in both languages", () => {
  assert.equal(text.bs.explore.results(3), "3 destinacije");
  assert.equal(text.en.explore.results(1), "1 destination");
});

test("names the counted results without the number, for the animated count", () => {
  assert.equal(text.bs.explore.resultsWord(3), "destinacije");
  assert.equal(text.bs.explore.resultsWord(12), "destinacija");
  assert.equal(text.en.explore.resultsWord(1), "destination");
  assert.equal(text.en.explore.resultsWord(0), "destinations");
});

test("counts itinerary items in both languages", () => {
  assert.deepEqual([1, 3, 5, 12].map(text.bs.trips.itinerary.count), ["1 stavka", "3 stavke", "5 stavki", "12 stavki"]);
  assert.deepEqual([1, 3].map(text.en.trips.itinerary.count), ["1 item", "3 items"]);
});

const keys = (value) => Object.entries(value).flatMap(([key, entry]) => (entry && typeof entry === "object" && !Array.isArray(entry) ? keys(entry).map((inner) => `${key}.${inner}`) : [key]));

test("itinerary texts exist in both languages", () => {
  assert.deepEqual(keys(text.bs.trips.itinerary), keys(text.en.trips.itinerary));
});

test("budget texts exist in both languages", () => {
  assert.deepEqual(keys(text.bs.budget), keys(text.en.budget));
});

test("accommodation texts exist in both languages", () => {
  assert.deepEqual(keys(text.bs.destinationPage), keys(text.en.destinationPage));
});

test("counts places to stay in both languages", () => {
  const { intro } = text.bs.destinationPage.stays;
  assert.deepEqual([1, 3, 30].map((count) => intro(count, "51 KM").split(",")[0]), ["1 objekat", "3 objekta", "30 objekata"]);
  assert.match(text.en.destinationPage.stays.intro(1, "51 BAM"), /^1 place to stay, from 51 BAM a night\./);
});

test("an approximate price in EUR has no cents", () => {
  assert.equal(formatEurRange({ min: 150.83, max: 234.17 }, "bs"), "151–234 €");
  assert.equal(formatEurRange({ min: 1150.83, max: 1234.17 }, "en"), "€1,151–1,234");
  assert.equal(formatEurRange({ min: 47.4, max: 47.1 }, "bs"), "47 €");
});

test("the day a price was checked is written the way the language writes dates", () => {
  assert.equal(formatDate("2026-12-06", "bs"), "6. 12. 2026.");
  assert.equal(formatDate("2026-12-06", "en"), "December 6, 2026");
});
