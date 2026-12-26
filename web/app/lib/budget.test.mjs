import assert from "node:assert/strict";
import test from "node:test";
import { BUDGET_LIMITS, categoryShares, EXPENSE_CATEGORIES, findAdded, parseKm, perPerson, planState, toEur } from "./budget.ts";
import { formatAmount, formatEur, formatKm, formatPlanUse, text } from "./i18n.ts";

const MAX = BUDGET_LIMITS.amountKm;
const value = (input) => {
  const parsed = parseKm(input, MAX);
  return parsed.ok ? parsed.value : parsed.error;
};

test("reads an amount the way people write it", () => {
  const cases = {
    "24": 24, "12,5": 12.5, "12.50": 12.5, "0,01": 0.01, "100.000": 100_000,
    "1.250": 1250, "1,250": 1250, "1 250": 1250, "1.250,50": 1250.5, "1,250.50": 1250.5, "1 250,50": 1250.5, "1250,5": 1250.5,
    " 24 KM ": 24, "24km": 24, "KM 24": 24, "24 BAM": 24, "1\u00a0250 KM": 1250,
  };
  for (const [input, expected] of Object.entries(cases)) assert.equal(value(input), expected, JSON.stringify(input));
});

test("three digits after a separator are thousands, unless nothing could stand before them", () => {
  assert.equal(value("12,505"), 12_505);
  assert.equal(value("0,505"), "decimals");
  assert.equal(value("1250,505"), "decimals");
  assert.equal(value("1.250,505"), "decimals");
});

test("an amount that is still being written is read as far as it goes", () => {
  assert.equal(value("12,"), 12);
  assert.equal(value(",5"), 0.5);
});

test("says why an amount cannot be read", () => {
  for (const input of ["", "   ", "KM"]) assert.equal(value(input), "empty", JSON.stringify(input));
  for (const input of ["abc", "-5", "+5", "1.2.3", "1.25.250", "12 50", "1.250.50", "1e5", "5 €", ",", "24 KM KM"]) assert.equal(value(input), "format", input);
  assert.equal(value("12,5055"), "decimals");
  for (const input of ["0", "0,00", "100000,01", "99999999999999999999999"]) assert.equal(value(input), "range", input);
});

test("the plan may be larger than an expense", () => {
  assert.deepEqual(parseKm("1.000.000", BUDGET_LIMITS.plannedKm), { ok: true, value: 1_000_000 });
  assert.deepEqual(parseKm("1.000.000,01", BUDGET_LIMITS.plannedKm), { ok: false, error: "range" });
});

test("says how the spending stands against the plan", () => {
  assert.deepEqual(planState(800, 412.4), { kind: "left", amountKm: 387.6 });
  assert.deepEqual(planState(800, 800), { kind: "spent", amountKm: 0 });
  assert.deepEqual(planState(800, 862), { kind: "over", amountKm: 62 });
  assert.deepEqual(planState(null, 862), { kind: "none", amountKm: 0 });
  // 0.3 - 0.1 is 0.19999999999999998 in floating point.
  assert.deepEqual(planState(0.3, 0.1), { kind: "left", amountKm: 0.2 });
});

test("the shares of the categories add up to 100", () => {
  const percents = (...amounts) => categoryShares(EXPENSE_CATEGORIES.map((category, index) => ({ category, amountKm: amounts[index] }))).map((share) => share.percent);
  assert.deepEqual(percents(240, 112.4, 60, 0, 0), [58, 27, 15, 0, 0]);
  assert.deepEqual(percents(0, 0, 0, 0, 0), [0, 0, 0, 0, 0]);
  assert.deepEqual(percents(1, 1, 1, 0, 0), [34, 33, 33, 0, 0]);
  assert.deepEqual(percents(999, 1, 0, 0, 0), [100, 0, 0, 0, 0]);
});

test("a category keeps its name and its amount next to its share", () => {
  assert.deepEqual(categoryShares([{ category: "food", amountKm: 24 }]), [{ category: "food", amountKm: 24, percent: 100 }]);
});

test("a share that rounds to nothing still shows that something was spent", () => {
  assert.equal(text.bs.budget.percent(0), "<1 %");
  assert.equal(text.bs.budget.percent(58), "58 %");
  assert.equal(text.en.budget.percent(58), "58%");
});

test("the amount per person is there only for more than one traveller", () => {
  assert.equal(perPerson(412.4, 2), 206.2);
  assert.equal(perPerson(100, 3), 33.33);
  assert.equal(perPerson(412.4, 1), null);
});

test("finds an expense that was saved although its answer was lost", () => {
  const lunch = { category: "food", amountKm: 24, description: null };
  const saved = (id, over) => ({ id, ...lunch, createdAt: "", ...over });
  const before = [saved("old")];
  assert.equal(findAdded(before, [saved("new"), saved("old")], lunch)?.id, "new");
  // The same lunch from yesterday is not the one that was just sent, and neither is what another tab added.
  assert.equal(findAdded(before, before, lunch), null);
  for (const other of [{ amountKm: 24.5 }, { category: "other" }, { description: "Kafa" }]) assert.equal(findAdded(before, [saved("new", other), saved("old")], lunch), null);
});

test("converts to EUR at the fixed rate", () => {
  assert.equal(toEur(1.95583), 1);
  assert.equal(toEur(800), 409.03);
  assert.equal(toEur(0), 0);
});

test("writes amounts in each language", () => {
  assert.equal(formatKm(412, "bs"), "412 KM");
  assert.equal(formatKm(412.4, "bs"), "412,40 KM");
  assert.equal(formatKm(1250.5, "bs"), "1.250,50 KM");
  assert.equal(formatKm(1250.5, "en"), "1,250.50 BAM");
  assert.equal(formatKm(412, "bs", "always"), "412,00 KM");
  assert.equal(formatEur(toEur(800), "bs"), "409,03 €");
  assert.equal(formatEur(toEur(2500), "bs"), "1.278,23 €");
  assert.equal(formatEur(toEur(2500), "en"), "€1,278.23");
});

test("an amount written into the form is read back unchanged", () => {
  for (const language of ["bs", "en"]) {
    for (const amount of [0.01, 12.5, 24, 1250, 1250.5, 100_000]) assert.equal(value(formatAmount(amount, language)), amount, `${language} ${amount}`);
  }
});

test("writes what was spent of a plan", () => {
  assert.equal(formatPlanUse(412.4, 800, "bs"), "412,40 od 800 KM");
  assert.equal(formatPlanUse(412.4, 800, "en"), "412.40 of 800 BAM");
  assert.equal(formatPlanUse(0, 800, "bs"), "0 od 800 KM");
  assert.equal(formatPlanUse(412.4, null, "bs"), "412,40 KM, bez plana");
  assert.equal(formatPlanUse(0, null, "bs"), "bez plana");
});

test("every category has a name in both languages", () => {
  for (const language of ["bs", "en"]) assert.deepEqual(Object.keys(text[language].budget.categories), [...EXPENSE_CATEGORIES]);
});
