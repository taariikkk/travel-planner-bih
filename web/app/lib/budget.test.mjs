import assert from "node:assert/strict";
import test from "node:test";
import {
  BUDGET_LIMITS, budgetFigure, categoryShares, createExpenseAdder, daysToSpend, EXPENSE_CATEGORIES, expenseDays, findAdded, parseKm, perDay, perPerson, planState,
  sumKm, todayIn, toEur,
} from "./budget.ts";
import { formatAmount, formatEur, formatKm, formatPlanUse, numberFormat, text } from "./i18n.ts";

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

test("the figure is what is left, what was spent without a plan, or what is over it", () => {
  assert.deepEqual(budgetFigure(1400, 447.7), { kind: "left", amountKm: 952.3, level: 952.3 / 1400 });
  assert.deepEqual(budgetFigure(380, 410), { kind: "over", amountKm: 30, level: 0 });
  assert.deepEqual(budgetFigure(800, 800), { kind: "spent", amountKm: 0, level: 0 });
  assert.deepEqual(budgetFigure(null, 268.4), { kind: "none", amountKm: 268.4, level: 0 });
  assert.deepEqual(budgetFigure(null, 0), { kind: "none", amountKm: 0, level: 0 });
});

test("a full plan fills the digits, and the last fening still shows", () => {
  assert.equal(budgetFigure(900, 0).level, 1);
  assert.equal(budgetFigure(1_000_000, 999_999.99).level, 0.05);
  assert.equal(budgetFigure(100, 90).level, 0.1);
});

const UNDER_WAY = { kind: "current", currentDay: 4 };
const AHEAD = { kind: "upcoming", daysUntil: 53, monthsUntil: null };

test("what is left is spread over the days that are still to come, today included", () => {
  assert.equal(daysToSpend(UNDER_WAY, 7), 4);
  assert.equal(daysToSpend({ kind: "current", currentDay: 7 }, 7), 1);
  for (const timing of [AHEAD, { kind: "undated" }]) assert.equal(daysToSpend(timing, 7), 7);
  assert.equal(daysToSpend({ kind: "past" }, 7), 0);
});

test("the amount for a day is rounded down, so that all the days together never pass what is left", () => {
  assert.equal(perDay(447.7, 4), 111.92);
  assert.equal(perDay(100, 3), 33.33);
  assert.equal(perDay(0.29, 29), 0.01);
  // One day has all of it, and a trip that is over has none.
  for (const days of [1, 0]) assert.equal(perDay(447.7, days), null);
});

test("amounts are added without the drift of decimals", () => {
  assert.equal(sumKm([0.1, 0.2]), 0.3);
  assert.equal(sumKm([]), 0);
  assert.equal(sumKm(Array(500).fill(0.07)), 35);
});

test("expenses stand by day, the oldest first, and those of the whole trip before all", () => {
  const spent = (id, dayNumber, amountKm) => ({ id, dayNumber, amountKm, category: "food", description: null, createdAt: "" });
  // Newest first, as the server answers.
  const expenses = [spent("e", 2, 0.2), spent("d", null, 270), spent("c", 6, 40), spent("b", 2, 0.1), spent("a", null, 82)];
  const shown = (days) => days.map(({ dayNumber, today, totalKm, expenses: own }) => [dayNumber, today, totalKm, own.map(({ id }) => id).join("")]);

  assert.deepEqual(shown(expenseDays(expenses, AHEAD)), [[null, false, 352, "ad"], [2, false, 0.3, "be"], [6, false, 40, "c"]]);
  // Today is there also without expenses, to be written into.
  assert.deepEqual(shown(expenseDays(expenses, UNDER_WAY)), [[null, false, 352, "ad"], [2, false, 0.3, "be"], [4, true, 0, ""], [6, false, 40, "c"]]);
  assert.deepEqual(shown(expenseDays(expenses, { kind: "current", currentDay: 2 })).map(([dayNumber, today]) => [dayNumber, today]), [[null, false], [2, true], [6, false]]);
  assert.deepEqual(expenseDays([], AHEAD), []);
});

test("a new expense starts on the day that is today", () => {
  assert.equal(todayIn(UNDER_WAY), 4);
  for (const timing of [AHEAD, { kind: "undated" }, { kind: "past" }]) assert.equal(todayIn(timing), null);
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
  const lunch = { category: "food", amountKm: 24, description: null, dayNumber: 1 };
  const saved = (id, over) => ({ id, ...lunch, createdAt: "", ...over });
  const before = [saved("old")];
  assert.equal(findAdded(before, [saved("new"), saved("old")], lunch)?.id, "new");
  // The same lunch added before is not the one that was just sent, and neither is what another tab added.
  assert.equal(findAdded(before, before, lunch), null);
  for (const other of [{ amountKm: 24.5 }, { category: "other" }, { description: "Kafa" }, { dayNumber: 2 }, { dayNumber: null }]) assert.equal(findAdded(before, [saved("new", other), saved("old")], lunch), null);
});

/* ---------- Adding: the one change that must not reach the server twice ---------- */

const HOTEL = { category: "accommodation", amountKm: 355.5, description: "Hotel Story, 3 noći", dayNumber: null };
const LONGER = { ...HOTEL, amountKm: 474, description: "Hotel Story, 4 noći" };
const LOST = { ok: false, problem: { kind: "unknown" } };

/** A budget on a server whose answers can get lost: `lose` names, per call, what the traveller does not get to see. */
function server(...lose) {
  const calls = [];
  let expenses = [{ id: "old", ...HOTEL, createdAt: "" }];
  const answer = (name, work) => async (...args) => {
    calls.push(name);
    const fate = lose.shift() ?? "answered";
    if (typeof fate === "object") return { ok: false, problem: fate };
    if (fate === "unsent") return LOST;
    const problem = work(...args);
    if (fate === "lost") return LOST;
    return problem ? { ok: false, problem } : { ok: true, data: { expenses } };
  };
  return {
    calls,
    remove: (id) => { expenses = expenses.filter((expense) => expense.id !== id); },
    added: () => expenses.filter(({ id }) => id !== "old").map(({ amountKm, description }) => [amountKm, description]),
    api: {
      read: answer("read", () => {}),
      send: answer("send", (request) => { expenses = [{ id: `new${calls.length}`, ...request, createdAt: "" }, ...expenses]; }),
      update: answer("update", (id, request) => {
        if (!expenses.some((expense) => expense.id === id)) return { kind: "expense-not-found" };
        expenses = expenses.map((expense) => (expense.id === id ? { ...expense, ...request } : expense));
      }),
    },
  };
}
const ONLY_HOTEL = [[355.5, HOTEL.description]];
const OLD = [{ id: "old", ...HOTEL, createdAt: "" }];

test("an expense is sent once, and the budget is read first only when nobody knows what is in it", async () => {
  const known = server();
  assert.equal((await createExpenseAdder(known.api)(HOTEL, OLD)).ok, true);
  assert.deepEqual(known.calls, ["send"]);

  const unknown = server();
  const result = await createExpenseAdder(unknown.api)(HOTEL);
  assert.equal(result.data.expenses.length, 2);
  assert.deepEqual(unknown.calls, ["read", "send"]);
  assert.deepEqual(unknown.added(), ONLY_HOTEL);
});

test("nothing is sent while the budget cannot be read, and the reason is passed on", async () => {
  for (const problem of [{ kind: "unknown" }, { kind: "not-found" }, { kind: "session" }]) {
    const { api, calls } = server(problem);
    assert.deepEqual(await createExpenseAdder(api)(HOTEL), { ok: false, problem });
    assert.deepEqual(calls, ["read"]);
  }
});

test("a refusal is an answer, so there is nothing to look for", async () => {
  for (const kind of ["expense-limit", "not-found", "session", "invalid"]) {
    const { api, calls } = server({ kind });
    assert.deepEqual(await createExpenseAdder(api)(HOTEL, OLD), { ok: false, problem: { kind } });
    assert.deepEqual(calls, ["send"]);
  }
});

test("when the answer is lost, the budget says that the expense is there", async () => {
  const { api, calls, added } = server("lost");
  const result = await createExpenseAdder(api)(HOTEL, OLD);
  assert.equal(result.ok, true);
  assert.equal(result.data.expenses.length, 2);
  assert.deepEqual(calls, ["send", "read"]);
  assert.deepEqual(added(), ONLY_HOTEL);
});

test("an expense that never reached the server is sent again, after another look", async () => {
  const { api, calls, added } = server("unsent");
  const add = createExpenseAdder(api);
  assert.deepEqual(await add(HOTEL, OLD), LOST);
  assert.equal((await add(HOTEL, OLD)).ok, true);
  // A slow server may have saved it after the first look, so a second try always looks again.
  assert.deepEqual(calls, ["send", "read", "read", "send"]);
  assert.deepEqual(added(), ONLY_HOTEL);
});

test("an expense that the server saves after the first look is not added twice", async () => {
  const slow = server("unsent");
  const add = createExpenseAdder(slow.api);
  assert.deepEqual(await add(HOTEL, OLD), LOST);
  await slow.api.send(HOTEL);
  assert.equal((await add(HOTEL, OLD)).ok, true);
  assert.deepEqual(slow.added(), ONLY_HOTEL);
});

test("while nobody knows, the traveller is told so, and trying again adds nothing twice", async () => {
  const { api, calls, added } = server("lost", "lost", "lost");
  const add = createExpenseAdder(api);
  assert.deepEqual(await add(HOTEL, OLD), { ok: false, problem: { kind: "unsure" } });
  assert.deepEqual(await add(HOTEL, OLD), { ok: false, problem: { kind: "unsure" } });
  assert.equal((await add(HOTEL, OLD)).ok, true);
  assert.deepEqual(calls, ["send", "read", "read", "read"]);
  assert.deepEqual(added(), ONLY_HOTEL);
});

test("a trip that is gone or a session that ended is said also after a lost answer", async () => {
  for (const kind of ["not-found", "session"]) {
    const { api } = server("lost", { kind });
    assert.deepEqual(await createExpenseAdder(api)(HOTEL, OLD), { ok: false, problem: { kind } });
  }
});

test("a form that says something else by now changes the expense that got through", async () => {
  const { api, calls, added } = server("lost", "lost");
  const add = createExpenseAdder(api);
  await add(HOTEL, OLD);
  const result = await add(LONGER, OLD);
  assert.equal(result.data.expenses.find(({ id }) => id !== "old").amountKm, 474);
  assert.deepEqual(calls, ["send", "read", "read", "update"]);
  assert.deepEqual(added(), [[474, LONGER.description]]);
});

test("an expense that got through is moved to the day that was chosen since", async () => {
  const { api, calls } = server("lost", "lost");
  const add = createExpenseAdder(api);
  await add(HOTEL, OLD);
  const result = await add({ ...HOTEL, dayNumber: 2 }, OLD);
  assert.deepEqual(result.data.expenses.map(({ id, dayNumber }) => [id, dayNumber]), [["new1", 2], ["old", null]]);
  assert.deepEqual(calls, ["send", "read", "read", "update"]);
});

test("the expense that got through is handed over when changing it fails, and stays the one that is changed", async () => {
  const { api, calls, added } = server("lost", "lost", "answered", "unsent");
  const add = createExpenseAdder(api);
  await add(HOTEL, OLD);
  const failed = await add(LONGER, OLD);
  assert.deepEqual(failed.problem, { kind: "unknown" });
  assert.equal(failed.found.expense.amountKm, 355.5);
  assert.equal(failed.found.budget.expenses.length, 2);
  assert.equal((await add(LONGER, OLD)).ok, true);
  assert.deepEqual(calls, ["send", "read", "read", "update", "update"]);
  assert.deepEqual(added(), [[474, LONGER.description]]);
});

test("an expense that was deleted while it was being changed is added anew", async () => {
  const gone = server("lost", "lost", "answered", "unsent");
  const add = createExpenseAdder(gone.api);
  await add(HOTEL, OLD);
  await add(LONGER, OLD);
  gone.remove("new1");
  assert.deepEqual((await add(LONGER, OLD)).problem, { kind: "unknown" });
  assert.deepEqual(gone.added(), []);
  assert.equal((await add(LONGER, OLD)).ok, true);
  assert.deepEqual(gone.added(), [[474, LONGER.description]]);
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

test("asks no browser for Bosnian numbers", () => {
  // Chrome and Edge say that they know Bosnian and then write 1,250.50. Node does know it, so the amounts above cannot tell.
  assert.doesNotMatch(numberFormat("bs").resolvedOptions().locale, /^bs/);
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
