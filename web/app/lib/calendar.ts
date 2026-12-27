import type { TripSummary } from "./api";

// The range calendar: which days a month has, what a click chooses and where a key moves. Dates are "YYYY-MM-DD", which sort
// like the days they stand for, and are counted in UTC, so daylight saving never shortens a day.

/** A chosen departure, and the return once that is chosen too. */
export type DateRange = { start: string; end: string | null };
/** What the calendar gives back: dates, or only how long the trip is. */
export type DateChoice = DateRange | { dayCount: number } | null;
/** The first and the last day to set off, and the most days a trip can have. */
export type Bounds = { first: string; last: string; days: number };
/** A month as people count it, January is 1. */
export type Month = { year: number; month: number };

const DAY_MS = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const plus = (date: string, days: number) => iso(Date.parse(date) + days * DAY_MS);
/** 0 is Monday. */
const weekday = (date: string) => (new Date(date).getUTCDay() + 6) % 7;
const daysIn = ({ year, month }: Month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export function monthOf(date: string): Month {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const index = year * 12 + month - 1 + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The days of a month, and how many places are empty before the first one in a week that starts on Monday. */
export function monthGrid(year: number, month: number): { lead: number; dates: string[] } {
  const first = iso(Date.UTC(year, month - 1, 1));
  return { lead: weekday(first), dates: Array.from({ length: daysIn({ year, month }) }, (_, index) => plus(first, index)) };
}

export function isRange(choice: DateChoice): choice is DateRange {
  return choice !== null && "start" in choice;
}

/** Days of the trip, both ends included. */
export function choiceDays(choice: DateChoice): number {
  if (choice === null) return 0;
  if (!isRange(choice)) return choice.dayCount;
  return choice.end === null ? 1 : Math.round((Date.parse(choice.end) - Date.parse(choice.start)) / DAY_MS) + 1;
}

const lastReturn = (start: string, { days }: Bounds) => plus(start, days - 1);

/** True for a day a click can choose. Past the last departure there are still the days of a trip that leaves on it. */
export function canPick(range: DateRange | null, date: string, bounds: Bounds): boolean {
  if (date < bounds.first) return false;
  return date <= bounds.last || (range !== null && range.end === null && date <= lastReturn(range.start, bounds));
}

/** The first click is the departure, the second the return. Before the departure, or with both chosen, it starts again. */
export function pickDay(range: DateRange | null, date: string, bounds: Bounds): DateRange | null {
  if (!canPick(range, date, bounds)) return range;
  if (range === null || range.end !== null || date < range.start) return { start: date, end: null };
  const last = lastReturn(range.start, bounds);
  return { start: range.start, end: date < last ? date : last };
}

/** The range to paint: the chosen one, or the one that a click on the day under the pointer would make. */
export function previewRange(range: DateRange | null, over: string | null, bounds: Bounds): { start: string; end: string } | null {
  if (range === null) return null;
  if (range.end !== null) return { start: range.start, end: range.end };
  const last = lastReturn(range.start, bounds);
  return { start: range.start, end: over === null || over < range.start ? range.start : over < last ? over : last };
}

export function clampDate(date: string, { first, last }: Bounds): string {
  return date < first ? first : date > last ? last : date;
}

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** The day a key moves to, inside the bounds; null for a key that moves nothing. */
export function moveDay(date: string, key: string, bounds: Bounds): string | null {
  if (key in STEPS) return clampDate(plus(date, STEPS[key]), bounds);
  if (key === "Home") return clampDate(plus(date, -weekday(date)), bounds);
  if (key === "End") return clampDate(plus(date, 6 - weekday(date)), bounds);
  if (key !== "PageUp" && key !== "PageDown") return null;
  const month = shiftMonth(monthOf(date), key === "PageUp" ? -1 : 1);
  return clampDate(iso(Date.UTC(month.year, month.month - 1, Math.min(Number(date.slice(8)), daysIn(month)))), bounds);
}

/** Every day of the trips that have dates. */
export function busyDates(trips: readonly Pick<TripSummary, "startDate" | "endDate">[]): Set<string> {
  return new Set(trips.flatMap(({ startDate, endDate }) =>
    startDate && endDate ? Array.from({ length: choiceDays({ start: startDate, end: endDate }) }, (_, index) => plus(startDate, index)) : []));
}
