import assert from "node:assert/strict";
import test from "node:test";
import { formatBestTime, formatKmRange, formatMonths, formatRecommendedStay, text } from "./i18n.ts";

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

test("formatBestTime says when a place is at its best in the middle of a sentence", () => {
  assert.equal(formatBestTime([6, 7, 8, 9], ["summer"], "bs"), "od juna do septembra");
  assert.equal(formatBestTime([6, 7, 8, 9], ["summer"], "en"), "from June to September");
  assert.equal(formatBestTime([1, 2, 12], [], "bs"), "od decembra do februara");
  assert.equal(formatBestTime([6], [], "bs"), "u junu");
  assert.equal(formatBestTime([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [], "bs"), "cijele godine");
});

test("formatBestTime names the months one by one when no stretch is longer than two", () => {
  assert.equal(formatBestTime([4, 5, 9, 10], ["spring", "autumn"], "bs"), "u aprilu, maju, septembru i oktobru");
  assert.equal(formatBestTime([4, 5, 9, 10], ["spring", "autumn"], "en"), "in April, May, September, and October");
  assert.equal(formatBestTime([1, 12], [], "bs"), "u decembru i januaru");
  assert.equal(formatBestTime([6, 7, 8, 12], [], "bs"), "od juna do augusta i u decembru");
});

test("formatBestTime falls back to the seasons, and to nothing when there are none", () => {
  assert.equal(formatBestTime([], ["summer"], "bs"), "ljeti");
  assert.equal(formatBestTime(null, ["winter", "summer"], "bs"), "zimi i ljeti");
  assert.equal(formatBestTime(null, ["spring", "autumn"], "bs"), "u proljeće i na jesen");
  assert.equal(formatBestTime(null, ["winter", "summer"], "en"), "in winter and summer");
  assert.equal(formatBestTime(null, ["spring", "summer", "autumn"], "bs"), "od proljeća do jeseni");
  assert.equal(formatBestTime(null, ["winter", "spring", "autumn"], "bs"), "od jeseni do proljeća");
  assert.equal(formatBestTime(null, ["spring", "summer", "autumn"], "en"), "from spring to autumn");
  assert.equal(formatBestTime(null, ["spring", "summer", "autumn", "winter"], "en"), "all year");
  assert.equal(formatBestTime(undefined, [], "bs"), null);
  assert.equal(formatBestTime([], ["monsoon"], "bs"), null);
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
