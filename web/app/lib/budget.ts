import type { CategoryTotal, Expense, ExpenseCategory, ExpenseRequest, TripBudget } from "./api";
import type { TripTiming } from "./dashboard";
import type { TripProblem } from "./trips";

/** Mirrors the limits of `Expense` and `Trip` in the API, which stay the final check. */
export const BUDGET_LIMITS = { amountKm: 100_000, plannedKm: 1_000_000, descriptionLength: 120 } as const;

/** In the order the API answers with. */
export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = ["accommodation", "food", "transport", "activities", "other"];

/** KM for one EUR: a fixed rate, so it is never asked for. */
export const EUR_RATE = 1.95583;

export type KmError = "empty" | "format" | "decimals" | "range";
export type ParsedKm = { ok: true; value: number } | { ok: false; error: KmError };

// Whole numbers of fening: sums and differences of decimals drift, 0.3 - 0.1 is not 0.2.
const toFening = (km: number) => Math.round(km * 100);

const CURRENCY = /^(?:km|bam)\s*|\s*(?:km|bam)$/i;
/** Digits, alone or in thousands (1), whose separator (2) repeats; then the decimal separator (3) and the decimals (4). */
const AMOUNT = /^([1-9]\d{0,2}(?:([\s.,])\d{3})(?:\2\d{3})*|\d*)(?:([.,])(\d*))?$/;

/**
 * Reads an amount the way people write it: "12,5", "12.50", "1.250", "1.250,50", "24 KM". Exactly three digits after a
 * separator are thousands, so "12,505" is 12505; the form shows how the amount was read before it is saved.
 */
export function parseKm(input: string, max: number): ParsedKm {
  const written = input.trim().replace(CURRENCY, "");
  if (!written) return { ok: false, error: "empty" };
  const [match, whole = "", thousands, decimal, decimals = ""] = written.match(AMOUNT) ?? [];
  if (match === undefined || !(whole || decimals) || (decimal && decimal === thousands)) return { ok: false, error: "format" };
  if (decimals.length > 2) return { ok: false, error: "decimals" };
  const value = Number(`${whole.replace(/\D/g, "") || "0"}.${decimals || "0"}`);
  return value > 0 && value <= max ? { ok: true, value } : { ok: false, error: "range" };
}

/** How the spending stands against the plan; the amount is what is left, or what is over. */
export type PlanState = { kind: "none" | "left" | "spent" | "over"; amountKm: number };

export function planState(plannedKm: number | null, totalKm: number): PlanState {
  if (plannedKm === null) return { kind: "none", amountKm: 0 };
  const left = toFening(plannedKm) - toFening(totalKm);
  return { kind: left > 0 ? "left" : left < 0 ? "over" : "spent", amountKm: Math.abs(left) / 100 };
}

/** The amount written large: what is left, what was spent without a plan, or what is over it. `level` is how full its digits stand. */
export type BudgetFigure = PlanState & { level: number };

/** While anything is left, there is water to be seen. */
const LEAST_LEVEL = 0.05;

export function budgetFigure(plannedKm: number | null, totalKm: number): BudgetFigure {
  const { kind, amountKm } = planState(plannedKm, totalKm);
  if (plannedKm === null) return { kind, amountKm: totalKm, level: 0 };
  return { kind, amountKm, level: kind === "left" ? Math.max(LEAST_LEVEL, amountKm / plannedKm) : 0 };
}

/** For one day and for all trips together; every other total comes from the server. */
export const sumKm = (amounts: readonly number[]) => amounts.reduce((sum, amount) => sum + toFening(amount), 0) / 100;

/** The number of the day that is today, or null while nobody travels. */
export const todayIn = (timing: TripTiming) => (timing.kind === "current" ? timing.currentDay : null);

/** The days that the rest of the money is for. Today still counts. */
export function daysToSpend(timing: TripTiming, dayCount: number): number {
  if (timing.kind === "past") return 0;
  return dayCount + 1 - (todayIn(timing) ?? 1);
}

/** Rounded down to a fening, so that all the days together never pass what is left. Null for a single day, which has all of it. */
export function perDay(leftKm: number, days: number): number | null {
  return days > 1 ? Math.floor(toFening(leftKm) / days) / 100 : null;
}

/** The expenses of one day, the oldest first. `dayNumber` is null for those of the whole trip. */
export type ExpenseDay = { dayNumber: number | null; today: boolean; totalKm: number; expenses: Expense[] };

/** The expenses without a day, then every day that has any, and today also when it is empty. `expenses` are newest first. */
export function expenseDays(expenses: readonly Expense[], timing: TripTiming): ExpenseDay[] {
  const today = todayIn(timing);
  const dayNumbers = new Set(expenses.map(({ dayNumber }) => dayNumber));
  if (today !== null) dayNumbers.add(today);
  return [...dayNumbers].sort((left, right) => (left ?? 0) - (right ?? 0)).map((dayNumber) => {
    const own = expenses.filter((expense) => expense.dayNumber === dayNumber).reverse();
    return { dayNumber, today: dayNumber !== null && dayNumber === today, totalKm: sumKm(own.map(({ amountKm }) => amountKm)), expenses: own };
  });
}

/** Whole percents that add up to 100: what rounding down leaves goes to the largest remainders. */
export function categoryShares(byCategory: readonly CategoryTotal[]): (CategoryTotal & { percent: number })[] {
  const amounts = byCategory.map(({ amountKm }) => toFening(amountKm));
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (total === 0) return byCategory.map((category) => ({ ...category, percent: 0 }));
  const percents = amounts.map((amount) => Math.floor((amount * 100) / total));
  const missing = 100 - percents.reduce((sum, percent) => sum + percent, 0);
  amounts
    .map((amount, index) => ({ index, remainder: (amount * 100) % total }))
    .sort((left, right) => right.remainder - left.remainder)
    .slice(0, missing)
    .forEach(({ index }) => { percents[index] += 1; });
  return byCategory.map((category, index) => ({ ...category, percent: percents[index] }));
}

/** Null for one traveller, who pays the total. */
export function perPerson(totalKm: number, travelers: number): number | null {
  return travelers > 1 ? Math.round(toFening(totalKm) / travelers) / 100 : null;
}

/**
 * The expense a request added, when its answer never came: one that was not there `before` and says the same. Null when
 * the request did not reach the server.
 */
export function findAdded(before: readonly Expense[], after: readonly Expense[], request: ExpenseRequest): Expense | null {
  const known = new Set(before.map(({ id }) => id));
  return after.find((expense) => !known.has(expense.id) && saysTheSame(expense, request)) ?? null;
}

/** Why a form stays open. `unsure`: the answer was lost, so the expense may have been added. */
export type ChangeProblem = TripProblem | { kind: "unsure" };

type BudgetAnswer = { ok: true; data: TripBudget } | { ok: false; problem: TripProblem };
type AddApi = {
  read(): Promise<BudgetAnswer>;
  send(request: ExpenseRequest): Promise<BudgetAnswer>;
  update(expenseId: string, request: ExpenseRequest): Promise<BudgetAnswer>;
};
/** `found` comes with a failed change: the expense an earlier try did add, which later tries go on changing. */
export type AddAnswer = { ok: true; data: TripBudget } | { ok: false; problem: ChangeProblem; found?: { budget: TripBudget; expense: Expense } };

/**
 * Adding is the one change that must not be sent twice. When its answer is lost, the budget says whether the server has
 * the expense, and every later try looks there again before it sends. One adder serves one form, from opening to closing.
 */
export function createExpenseAdder({ read, send, update }: AddApi) {
  /** What was sent but never answered, with the expenses from before it. */
  let unanswered: { request: ExpenseRequest; before: readonly Expense[] } | null = null;
  /** An expense that did get through, although the form has changed since. */
  let addedId: string | null = null;

  async function change(expenseId: string, request: ExpenseRequest): Promise<BudgetAnswer> {
    const answer = await update(expenseId, request);
    if (answer.ok || answer.problem.kind !== "expense-not-found") return answer;
    // Deleted in another tab, so the next try adds it anew.
    addedId = null;
    return { ok: false, problem: { kind: "unknown" } };
  }

  /** `before` holds the expenses the budget is known to have; without them it is read first. */
  return async function add(request: ExpenseRequest, before?: readonly Expense[]): Promise<AddAnswer> {
    if (addedId) return change(addedId, request);
    if (unanswered || !before) {
      const current = await read();
      if (!current.ok) return unanswered && current.problem.kind === "unknown" ? { ok: false, problem: { kind: "unsure" } } : current;
      const expense = unanswered && findAdded(unanswered.before, current.data.expenses, unanswered.request);
      if (unanswered && expense) {
        const sent = unanswered.request;
        unanswered = null;
        if (saysTheSame(sent, request)) return current;
        addedId = expense.id;
        const answer = await change(expense.id, request);
        return answer.ok || !addedId ? answer : { ...answer, found: { budget: current.data, expense } };
      }
      before = current.data.expenses;
    }
    const answer = await send(request);
    if (answer.ok || answer.problem.kind !== "unknown") {
      unanswered = null;
      return answer;
    }
    unanswered = { request, before };
    const current = await read();
    if (!current.ok) return current.problem.kind === "unknown" ? { ok: false, problem: { kind: "unsure" } } : current;
    if (!findAdded(before, current.data.expenses, request)) return answer;
    unanswered = null;
    return current;
  };
}

const saysTheSame = (left: ExpenseRequest, right: ExpenseRequest) =>
  left.category === right.category && toFening(left.amountKm) === toFening(right.amountKm)
  && left.description === right.description && left.dayNumber === right.dayNumber;

export function toEur(km: number): number {
  return Math.round(toFening(km) / EUR_RATE) / 100;
}
