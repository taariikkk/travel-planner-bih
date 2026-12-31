// The list of all budgets: how high its rows are, where the words stand on them and what they say.
// Lengths are CSS pixels and y points down. No runtime imports: node's test runner loads this file as it is.
import type { TripBudgetSummary } from "./api";
import type { PlanState } from "./budget";
import type { TripTiming } from "./dashboard";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/* ---------- Heights ---------- */

/** `grown` is a row that is pointed at, which only a mouse or the keyboard does. */
export const ROWS = {
  wide: { first: 372, rest: 106, grown: 206, gap: 9 },
  phone: { first: 236, rest: 104, grown: 104, gap: 8 },
} as const;

/** The first row gives as much as the chosen one takes, so that nothing below them moves. */
export function rowHeights(count: number, chosen: number, wide: boolean): number[] {
  const { first, rest, grown } = ROWS[wide ? "wide" : "phone"];
  return Array.from({ length: count }, (_, index) => {
    if (index === 0) return chosen > 0 ? first - (grown - rest) : first;
    return index === chosen ? grown : rest;
  });
}

export function rowTops(heights: readonly number[], wide: boolean): number[] {
  const { gap } = ROWS[wide ? "wide" : "phone"];
  let top = 0;
  return heights.map((height) => {
    const own = top;
    top += height + gap;
    return own;
  });
}

export function listHeight(count: number, wide: boolean): number {
  const { first, rest, gap } = ROWS[wide ? "wide" : "phone"];
  return count === 0 ? 0 : first + (count - 1) * (rest + gap);
}

/** What the header covers. */
const UNDER_HEADER = 84;
type ListView = {
  /** Where the list begins on the page. */
  top: number;
  heights: readonly number[];
  index: number;
  /** How far the page was scrolled when the trip was opened. */
  last: number;
  screen: number;
  wide: boolean;
};
/** How far the list has to be scrolled when the trip at `index` is closed. That is where it was, unless the trip was opened from elsewhere. */
export function scrollToRow({ top, heights, index, last, screen, wide }: ListView): number {
  const upper = top + rowTops(heights, wide)[index];
  const height = heights[index];
  const seen = upper >= (last > 0 ? last + UNDER_HEADER : 0) && upper + height <= last + screen;
  return seen ? last : Math.max(0, upper - (screen - height) / 2);
}

/* ---------- Words on a row ---------- */

/** Under this width of a row the amount stands beside the state, as on a phone. */
export const NARROW_ROW = 480;
/** The size of the type that a name is written in. A low row shows it scaled down. */
export const NAME_SIZE = { wide: 72, narrow: 38 } as const;
/** The smallest a name gets. One that is still too long ends with an ellipsis. */
export const LEAST_NAME = { wide: 24, narrow: 20 } as const;
const BESIDE_AMOUNT = 24;

type RowRoom = {
  height: number;
  first: boolean;
  /** Under `NARROW_ROW` the amount stands beside the state, and the name above both. */
  narrow: boolean;
  /** Between the margins of the row, and how wide the name (in its full size) and the amount are. Without them there is room for all. */
  room?: number;
  nameWidth?: number;
  sumWidth?: number;
};
/** The upper edges of the words from the top of the row; `scale` is that of the name, from its lower left corner, and `width` where it has to end, unscaled. */
export type RowWords = { scale: number; width: number; name: number; state: number; sum: number };

export function rowWords({ height, first, narrow, room = Infinity, nameWidth = 0, sumWidth = 0 }: RowRoom): RowWords {
  const { rest, first: full } = ROWS[narrow ? "phone" : "wide"];
  const open = clamp((height - rest) / (full - rest));
  const fit = (wanted: number, free: number, size: "wide" | "narrow") => {
    const scale = Math.max(LEAST_NAME[size] / NAME_SIZE[size], nameWidth > 0 ? Math.min(wanted, free / nameWidth) : wanted);
    return { scale, width: free / scale };
  };
  if (narrow) {
    const line = mix(height / 2 + 11, height - 58, open);
    return { ...fit(mix(0.86, 1, open), room, "narrow"), name: line - 36, state: line + 8, sum: line + 3 };
  }
  // The words of the first row keep to its foot, also while it gives room to another one.
  const low = first ? 1 : open;
  const line = mix(height / 2 + 2, height - 62, low);
  const beside = 1 - clamp((open - 0.4) / 0.2);
  return {
    ...fit(mix(0.5, 1, open), room - beside * (sumWidth + BESIDE_AMOUNT), "wide"),
    name: line - 72,
    state: line + 10,
    sum: mix(height / 2 - 20, height - 55, low),
  };
}

/* ---------- What a row says ---------- */

export type RowSum =
  | { kind: "nothing" }
  | { kind: "only-plan"; plannedKm: number }
  | { kind: "no-plan"; amountKm: number }
  | { kind: "of-plan"; amountKm: number; plannedKm: number }
  | { kind: "over"; amountKm: number; plannedKm: number; overKm: number }
  | { kind: "past"; amountKm: number; plannedKm: number; leftKm: number };

/** What was spent, and what of. Only once a trip is over does the row say what was left. */
export function rowSum(plan: PlanState, { plannedKm, totalKm: amountKm }: Pick<TripBudgetSummary, "plannedKm" | "totalKm">, timing: Pick<TripTiming, "kind">): RowSum {
  if (plannedKm === null) return amountKm > 0 ? { kind: "no-plan", amountKm } : { kind: "nothing" };
  if (amountKm === 0) return { kind: "only-plan", plannedKm };
  if (plan.kind === "over") return { kind: "over", amountKm, plannedKm, overKm: plan.amountKm };
  if (plan.kind === "left" && timing.kind === "past") return { kind: "past", amountKm, plannedKm, leftKm: plan.amountKm };
  return { kind: "of-plan", amountKm, plannedKm };
}

/* ---------- The mouse ---------- */

type Heading = { x: number; y: number; dx: number; dy: number };

/** Whether the mouse, if it goes on as it does, comes to the budget beside the list. Then the rows it crosses are only in its way. */
export function headsForSide({ x, y, dx, dy }: Heading, { edge, top, bottom }: { edge: number; top: number; bottom: number }): boolean {
  if (dx <= 0) return false;
  const there = y + (dy / dx) * Math.max(0, edge - x);
  return there >= top && there <= bottom;
}
