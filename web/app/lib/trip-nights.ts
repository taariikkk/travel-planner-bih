// Where the nights of a trip are spent. The night belongs to the day before it, so a day starts where the last one ended.
// No runtime imports: node's test runner loads this file as it is.
import type { TripAccommodation, TripDay } from "./api";

export type Night = { dayNumber: number; accommodation: TripAccommodation | null };
/** The days of a trip, all of them and in order. */
type Days = readonly Pick<TripDay, "dayNumber" | "accommodation">[];

const nightOf = (days: Days, dayNumber: number) => days.find((day) => day.dayNumber === dayNumber)?.accommodation ?? null;
const between = (days: Days, first: number, last: number) => days.filter(({ dayNumber }) => dayNumber >= first && dayNumber <= last);

/** Where the traveller wakes up on a day, and where the night after it is spent. */
export function nightsAround(days: Days, dayNumber: number): { from: TripAccommodation | null; to: TripAccommodation | null } {
  return { from: nightOf(days, dayNumber - 1), to: nightOf(days, dayNumber) };
}

/** How many nights in a row, from this one on, are spent in the same place, or nowhere yet. */
function sameNights(days: Days, first: number): number {
  const id = nightOf(days, first)?.id;
  const rest = days.filter(({ dayNumber }) => dayNumber >= first);
  const other = rest.findIndex(({ accommodation }) => accommodation?.id !== id);
  return other < 0 ? rest.length : other;
}

/**
 * How many nights a choice is for, until the traveller says otherwise: the rest of the stay it replaces, or the free
 * nights ahead. The night after the last day is usually spent at home, and how several destinations share the nights is
 * not known.
 */
export function nightsAhead({ days, destinations }: { days: Days; destinations: readonly unknown[] }, first: number): number {
  const run = sameNights(days, first);
  if (nightOf(days, first)) return run;
  return destinations.length > 1 ? 1 : Math.max(1, Math.min(run, days.length - first));
}

/** What changes when `count` nights from `first` on get this stay. The same one for fewer nights gives the rest of them back. */
export function stayChange(days: Days, first: number, count: number, accommodation: TripAccommodation | null): Night[] {
  const now = nightOf(days, first);
  const last = first + count - 1;
  const given = now && now.id === accommodation?.id ? between(days, last + 1, first + sameNights(days, first) - 1) : [];
  return [
    ...between(days, first, last).map(({ dayNumber }) => ({ dayNumber, accommodation })),
    ...given.map(({ dayNumber }) => ({ dayNumber, accommodation: null })),
  ];
}

/** The nights among these that are spent somewhere else than in `keepId`. */
export function otherStays(days: Days, first: number, count: number, keepId: string | null): number[] {
  return between(days, first, first + count - 1).flatMap(({ dayNumber, accommodation }) => (accommodation && accommodation.id !== keepId ? dayNumber : []));
}

/** Some nights in a row. */
export type NightRange = { first: number; count: number };

/**
 * What a form that is not a picker changes: these nights get the stay, and no others. `days` is the plan from before the
 * form was sent for the first time, so nights that only its `earlier` try changed go back to how they were.
 */
export function planStay(days: Days, accommodation: TripAccommodation, next: NightRange | null, earlier: NightRange | null): Night[] {
  const holds = (range: NightRange | null, dayNumber: number) => range !== null && dayNumber >= range.first && dayNumber < range.first + range.count;
  return days.flatMap((day): Night[] => {
    if (holds(next, day.dayNumber)) return [{ dayNumber: day.dayNumber, accommodation }];
    return holds(earlier, day.dayNumber) ? [{ dayNumber: day.dayNumber, accommodation: day.accommodation }] : [];
  });
}

/** Where a stay most likely starts: where it already is in the plan, else on the first free night. */
export function firstNightFor(days: Days, accommodationId: string): number {
  return (days.find(({ accommodation }) => accommodation?.id === accommodationId) ?? days.find(({ accommodation }) => !accommodation))?.dayNumber ?? 1;
}
