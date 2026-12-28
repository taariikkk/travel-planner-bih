// What the overview says about a trip. No runtime imports: node's test runner loads this file as it is.
import type { ItineraryItem, SavedPlace, TripDay, TripDestination, TripDetails, TripPlace } from "./api";
import type { PlanState } from "./budget";
import type { DateChoice } from "./calendar";
import type { Traveller } from "./day-bridge";

const DAY_MS = 86_400_000;
/** A "YYYY-MM-DD" date is read as midnight in UTC, so daylight saving never shortens a day. */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/* ---------- The greeting ---------- */

export type Greeting = "morning" | "day" | "evening";

/** By the visitor's own clock. Until four in the morning it is still last night. */
export function greetingAt(hour: number): Greeting {
  if (hour < 4 || hour >= 18) return "evening";
  return hour < 11 ? "morning" : "day";
}

export function firstName(displayName: string | null | undefined): string | null {
  return displayName?.trim().split(/\s+/)[0] || null;
}

/* ---------- Where the trip stands ---------- */

/** `monthsUntil` is null while a departure is counted in days, which is under two months. */
export type TripTiming =
  | { kind: "undated" }
  | { kind: "past" }
  | { kind: "upcoming"; daysUntil: number; monthsUntil: number | null }
  | { kind: "current"; currentDay: number };

const DAYS_PER_MONTH = 30.4;
const IN_MONTHS_FROM = 60;

export function tripTiming({ startDate, endDate }: Pick<TripDetails, "startDate" | "endDate">, today: string): TripTiming {
  if (!startDate || !endDate) return { kind: "undated" };
  if (endDate < today) return { kind: "past" };
  const daysUntil = daysBetween(today, startDate);
  if (daysUntil <= 0) return { kind: "current", currentDay: 1 - daysUntil };
  return { kind: "upcoming", daysUntil, monthsUntil: daysUntil < IN_MONTHS_FROM ? null : Math.round(daysUntil / DAYS_PER_MONTH) };
}

/** Where the light of the traveller belongs on the bridge, `minutes` after midnight in Sarajevo. */
export function travellerOf(timing: TripTiming, minutes: number): Traveller | null {
  if (timing.kind === "upcoming") return { daysUntil: timing.daysUntil };
  return timing.kind === "current" ? { currentDay: timing.currentDay, dayShare: minutes / (24 * 60) } : null;
}

/* ---------- The bridge ---------- */

/** One arch. `stay` is where the night after the day is spent. */
export type BridgeDay = { dayNumber: number; date: string | null; itemCount: number; stay: string | null; past: boolean };

/** Without `today` no day is over, as on the page behind a link, where nobody travels. */
export function bridgeDays({ days }: Pick<TripDetails, "days">, today: string | null): BridgeDay[] {
  return days.map(({ dayNumber, date, items, accommodation }) => ({
    dayNumber, date, itemCount: items.length, stay: accommodation?.name ?? null, past: date !== null && today !== null && date < today,
  }));
}

/** How many arches stand for a trip nobody has given a length yet. */
const SKETCHED_DAYS = 3;

/** The bridge of a trip that is only being chosen: free days, with dates once there are some. */
export function plannedDays(when: DateChoice): BridgeDay[] {
  const start = when && "start" in when ? when.start : null;
  const length = when === null ? SKETCHED_DAYS : "start" in when ? daysBetween(when.start, when.end ?? when.start) + 1 : when.dayCount;
  return Array.from({ length }, (_, index) => ({
    dayNumber: index + 1, date: start && new Date(Date.parse(start) + index * DAY_MS).toISOString().slice(0, 10), itemCount: 0, stay: null, past: false,
  }));
}

/* ---------- What is still missing ---------- */

/** One entry for each day or night; `next` is the first one that misses something. */
export type Reading = { filled: boolean[]; firstDay: number; done: number; next: number | null };
export type Readings = { days: Reading; /** Null when no night is left. */ nights: Reading | null; ready: boolean };

function read(days: readonly TripDay[], isFilled: (day: TripDay) => boolean): Reading {
  const filled = days.map(isFilled);
  return { filled, firstDay: days[0].dayNumber, done: filled.filter(Boolean).length, next: days.find((day) => !isFilled(day))?.dayNumber ?? null };
}

/** On the way, days that are over can no longer miss anything. The night after the last day is usually spent at home. */
export function readings(trip: Pick<TripDetails, "startDate" | "endDate" | "days">, plan: PlanState, today: string): Readings {
  const timing = tripTiming(trip, today);
  const left = trip.days.slice(timing.kind === "current" ? timing.currentDay - 1 : 0);
  const days = read(left, ({ items }) => items.length > 0);
  const nights = left.length > 1 ? read(left.slice(0, -1), ({ accommodation }) => accommodation !== null) : null;
  const paid = plan.kind === "left" || plan.kind === "spent";
  return { days, nights, ready: days.next === null && !nights?.next && paid };
}

/* ---------- On the way ---------- */

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** The first stop with a fixed hour that has not come yet. Stops without one have no hour to promise. */
export function nextStop(day: Pick<TripDay, "items"> | undefined, minutes: number): (ItineraryItem & { startTime: string }) | null {
  const fixed = (day?.items ?? []).filter((item): item is ItineraryItem & { startTime: string } => item.startTime !== null && minutesOf(item.startTime) > minutes);
  return fixed.sort((left, right) => minutesOf(left.startTime) - minutesOf(right.startTime))[0] ?? null;
}

/**
 * How many stops of the day are behind the traveller: the time of one has run out, or a later one has begun. Stops without
 * a time are only over together with one that has it.
 */
export function stopsOver(stops: readonly { time: string | null; minutes: number }[], now: number): number {
  const last = stops.findLastIndex(({ time, minutes }) => time !== null && minutesOf(time) + minutes <= now);
  const begun = stops.findLastIndex(({ time }) => time !== null && minutesOf(time) <= now);
  return Math.max(last + 1, begun);
}

/* ---------- Saved places ---------- */

/** A destination that was saved itself, not one that a saved place belongs to. */
export type SavedTown = SavedPlace & { destination: TripDestination };
export type SavedSpot = SavedPlace & { place: TripPlace };
export const isSavedTown = (saved: SavedPlace): saved is SavedTown => saved.destinationId !== null && saved.destination !== null;
export const isSavedSpot = (saved: SavedPlace): saved is SavedSpot => saved.place !== null;

/** The saved destination that gets the big photo: the newest one the open trip does not visit yet, else the newest at all. */
export function savedFeature(saved: readonly SavedPlace[], trip: Pick<TripDetails, "destinations"> | null, hasPhoto: (destination: TripDestination) => boolean): SavedTown | null {
  const towns = saved.filter(isSavedTown).filter(({ destination }) => hasPhoto(destination));
  const visited = new Set(trip?.destinations.map(({ id }) => id));
  return towns.find(({ destination }) => !visited.has(destination.id)) ?? towns[0] ?? null;
}

const SAVED_AT_START = 12;

/** What stands below the big photo: the newest first, and only the first twelve until all of them are asked for. */
export function savedLists(saved: readonly SavedPlace[], feature: SavedTown | null, all: boolean): { towns: SavedTown[]; places: SavedSpot[]; hidden: number } {
  const others = saved.filter((one) => one.id !== feature?.id && (isSavedTown(one) || isSavedSpot(one)));
  const shown = all ? others : others.slice(0, SAVED_AT_START);
  return { towns: shown.filter(isSavedTown), places: shown.filter(isSavedSpot), hidden: others.length - shown.length };
}

const NAMED_CLOSE_BY = 3;

/** Saved places that belong to a saved destination, by name. */
export function savedCloseBy(saved: readonly SavedPlace[], { destination }: SavedTown): string[] {
  return saved.filter(isSavedSpot).filter((one) => one.destination?.id === destination.id).slice(0, NAMED_CLOSE_BY).map(({ place }) => place.name);
}
