import assert from "node:assert/strict";
import test from "node:test";
import { formatKmRange, formatMonths, formatRecommendedStay, text } from "./i18n.ts";

test("formatMonths joins neighbouring months into ranges", () => {
  assert.equal(formatMonths([4, 5, 9, 10], "bs"), "april–maj i septembar–oktobar");
  assert.equal(formatMonths([4, 5, 9, 10], "en"), "April–May and September–October");
  assert.equal(formatMonths([6], "bs"), "jun");
  assert.equal(formatMonths([5, 6, 7, 8, 9, 10], "en"), "May–October");
});

test("formatMonths runs a range across the new year", () => {
  assert.equal(formatMonths([1, 2, 3, 6, 7, 8, 9, 12], "bs"), "decembar–mart i jun–septembar");
  assert.equal(formatMonths([12, 1], "en"), "December–January");
});

test("formatMonths reads a whole year as all year and nothing as null", () => {
  assert.equal(formatMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "bs"), "cijele godine");
  assert.equal(formatMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "en"), "all year");
  assert.equal(formatMonths([], "bs"), null);
  assert.equal(formatMonths(undefined, "en"), null);
  assert.equal(formatMonths([0, 13], "en"), null);
});

test("formatKmRange writes KM in Bosnian and BAM in English", () => {
  assert.equal(formatKmRange({ min: 45, max: 80 }, "bs"), "45–80 KM");
  assert.equal(formatKmRange({ min: 45, max: 80 }, "en"), "45–80 BAM");
  assert.equal(formatKmRange({ min: 10, max: 10 }, "bs"), "10 KM");
  assert.equal(formatKmRange({ min: 7.5, max: 12.25 }, "bs"), "7,5–12,25 KM");
});

test("formatRecommendedStay names the ideal number of days", () => {
  assert.equal(formatRecommendedStay(2, "bs"), "idealno 2 dana");
  assert.equal(formatRecommendedStay(1, "en"), "ideally 1 day");
});

test("the daily budget exclusions read as one sentence", () => {
  assert.equal(text.bs.destinationPage.story.budgetExcludes(["accommodation", "transport", "activities"]), "Ne uključuje smještaj, prijevoz i ture.");
  assert.equal(text.en.destinationPage.story.budgetExcludes(["accommodation"]), "Excludes accommodation.");
});
