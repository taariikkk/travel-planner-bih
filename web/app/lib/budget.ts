import type { CategoryTotal, Expense, ExpenseCategory, ExpenseRequest } from "./api";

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
  return after.find(({ id, category, amountKm, description }) =>
    !known.has(id) && category === request.category && toFening(amountKm) === toFening(request.amountKm) && description === request.description) ?? null;
}

export function toEur(km: number): number {
  return Math.round(toFening(km) / EUR_RATE) / 100;
}
