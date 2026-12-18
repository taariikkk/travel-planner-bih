import assert from "node:assert/strict";
import test from "node:test";
import { pluralBs, text } from "./i18n.ts";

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
