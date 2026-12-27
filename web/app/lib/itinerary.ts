// The rules of a trip's day-by-day plan. No runtime imports: node's test runner loads this file as it is.
import type { ItineraryItem, SavedPlace, TripDay, TripPlace } from "./api";

/** Mirrors the limits of `Trip` and `TripService` in the API, which stay the final check. */
export const ITINERARY_LIMITS = {
  itemsPerDay: 15,
  titleLength: 120,
  notesLength: 500,
  minMinutes: 5,
  maxMinutes: 720,
} as const;

/* ---------- Order: which item is where, also while one of them is held ---------- */

/** The item ids of one day, in order. */
export type DayLayout = { dayNumber: number; itemIds: string[] };

const inOrder = (items: readonly ItineraryItem[]) => [...items].sort((left, right) => left.order - right.order);

export function layoutOf(days: readonly TripDay[]): DayLayout[] {
  return days.map((day) => ({ dayNumber: day.dayNumber, itemIds: inOrder(day.items).map((item) => item.id) }));
}

export function reorderDay(layout: readonly DayLayout[], dayNumber: number, itemIds: readonly string[]): DayLayout[] {
  return layout.map((day) => (day.dayNumber === dayNumber ? { dayNumber, itemIds: [...itemIds] } : day));
}

/** The held layout with what changed in the trip meanwhile: items and days that left, and those that came. */
export function syncLayout(layout: readonly DayLayout[], days: readonly TripDay[]): DayLayout[] {
  const current = layoutOf(days);
  const known = new Set(current.flatMap((day) => day.itemIds));
  const placed = new Set(layout.flatMap((day) => day.itemIds));
  return current.map(({ dayNumber, itemIds }) => {
    const held = layout.find((day) => day.dayNumber === dayNumber)?.itemIds ?? [];
    return { dayNumber, itemIds: [...held.filter((id) => known.has(id)), ...itemIds.filter((id) => !placed.has(id))] };
  });
}

export type ItemSpot = { dayNumber: number; position: number };

export function spotOf(layout: readonly DayLayout[], itemId: string): ItemSpot | null {
  for (const { dayNumber, itemIds } of layout) {
    const position = itemIds.indexOf(itemId);
    if (position >= 0) return { dayNumber, position };
  }
  return null;
}

/** Where a held item was let go, or null when that is the place it came from. */
export function moveBetween(days: readonly TripDay[], layout: readonly DayLayout[], itemId: string): ItemSpot | null {
  const from = spotOf(layoutOf(days), itemId);
  const to = spotOf(layout, itemId);
  return from && to && (from.dayNumber !== to.dayNumber || from.position !== to.position) ? to : null;
}

/** Every day with its items as `layout` has them. */
export function dayItems(days: readonly TripDay[], layout: readonly DayLayout[]): { day: TripDay; items: ItineraryItem[] }[] {
  const items = new Map(days.flatMap((day) => day.items).map((item) => [item.id, item]));
  return days.map((day) => ({
    day,
    items: (layout.find((entry) => entry.dayNumber === day.dayNumber)?.itemIds ?? []).flatMap((id) => items.get(id) ?? []),
  }));
}

/** The item that takes the focus once `itemId` leaves the day: the next one, else the one before it. */
export function neighbourOf(itemIds: readonly string[], itemId: string): string | null {
  const index = itemIds.indexOf(itemId);
  return index < 0 ? null : itemIds[index + 1] ?? itemIds[index - 1] ?? null;
}

/* ---------- Details of an item ---------- */

export function itemName(item: Pick<ItineraryItem, "place" | "title">): string {
  return item.place?.name ?? item.title ?? "";
}

/** Minutes by the kind of place, for a stay the traveller has not set. Cafés, galleries and zoos are an assumption. */
const MINUTES_BY_CATEGORY: Record<string, number> = {
  restaurant: 60, restoran: 60, cafe: 30, museum: 60, gallery: 60, zoo: 60, historic: 45, attraction: 30, atrakcija: 30,
  viewpoint: 30, peak: 90, waterfall: 90, cave: 90,
};
const UNKNOWN_CATEGORY_MINUTES = 45;
const FREE_ITEM_MINUTES = 60;
const STEP_MINUTES = 15;

export function defaultDuration(item: Pick<ItineraryItem, "place">): number {
  if (!item.place) return FREE_ITEM_MINUTES;
  return MINUTES_BY_CATEGORY[item.place.category.toLocaleLowerCase("bs")] ?? UNKNOWN_CATEGORY_MINUTES;
}

/** The next quarter hour up or down. */
export function stepDuration(minutes: number, direction: -1 | 1): number {
  const next = direction > 0 ? Math.floor(minutes / STEP_MINUTES) * STEP_MINUTES + STEP_MINUTES : Math.ceil(minutes / STEP_MINUTES) * STEP_MINUTES - STEP_MINUTES;
  return Math.min(ITINERARY_LIMITS.maxMinutes, Math.max(ITINERARY_LIMITS.minMinutes, next));
}

/** "45 min", "1 h", "1 h 15 min": the same in both languages. */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours} h`, rest > 0 && `${rest} min`].filter(Boolean).join(" ");
}

/** The API answers "12:30:00"; people and time fields read "12:30". */
export function formatClock(time: string | null): string {
  return time?.slice(0, 5) ?? "";
}

export function normalizeNotes(value: string): string | null {
  return value.trim().slice(0, ITINERARY_LIMITS.notesLength) || null;
}

export function normalizeTitle(value: string): string | null {
  return value.trim().slice(0, ITINERARY_LIMITS.titleLength) || null;
}

/* ---------- The place picker ---------- */

/**
 * Where the next place goes. `chain` starts with the item to add after, followed by what was added since, so
 * several places added in a row stay in that order. Null means the end of the day.
 */
export function insertPosition(itemIds: readonly string[], chain: readonly string[]): number | null {
  const last = chain.findLast((id) => itemIds.includes(id));
  return last === undefined ? null : itemIds.indexOf(last) + 1;
}

/** The days each place is planned on, by place id. */
export function plannedDays(days: readonly TripDay[]): Map<string, number[]> {
  const planned = new Map<string, number[]>();
  for (const day of days) {
    for (const placeId of new Set(day.items.flatMap((item) => item.place?.id ?? []))) {
      planned.set(placeId, [...planned.get(placeId) ?? [], day.dayNumber]);
    }
  }
  return planned;
}

/* ---------- "Add to a day" on the page of a destination ---------- */

export type DayChoice = { day: TripDay; count: number; state: "available" | "added" | "full" };

/** The days a place can go to. One that has it already can be chosen again: the same place may be visited twice. */
export function dayChoices({ days }: { days: readonly TripDay[] }, placeId: string): DayChoice[] {
  return days.map((day) => {
    const count = day.items.length;
    const added = day.items.some(({ place }) => place?.id === placeId);
    return { day, count, state: count >= ITINERARY_LIMITS.itemsPerDay ? "full" : added ? "added" : "available" };
  });
}

/** The day that the end of an address leads to ("#day-2", the id of the day on the page); null when the trip has no such day. */
export function dayOfHash(hash: string, dayCount: number): number | null {
  const dayNumber = Number(/^#day-([1-9]\d?)$/.exec(hash)?.[1]);
  return dayNumber <= dayCount ? dayNumber : null;
}

/* ---------- Where things are ---------- */

type Point = { latitude: number; longitude: number };
/** A destination that was imported without coordinates has no known location. */
type MaybePlaced = { latitude: number | null; longitude: number | null };

export const isPlaced = <T extends MaybePlaced>(option: T): option is T & Point => option.latitude !== null && option.longitude !== null;

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Kilometres in a straight line. Only orders and labels the picker; stored distances come from PostGIS. */
export function distanceBetween(from: Point, to: Point): number {
  const latitude = radians(to.latitude - from.latitude);
  const longitude = radians(to.longitude - from.longitude);
  const chord = Math.sin(latitude / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(longitude / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(chord));
}

/** Where the traveller comes from: the last place before `position` (null is the end), else where the days before ended, at a hotel or a place. */
export function lastPlaceBefore(days: readonly TripDay[], dayNumber: number, position: number | null): (Point & { id: string }) | null {
  const before = days.filter((day) => day.dayNumber <= dayNumber).flatMap((day) => {
    const items = inOrder(day.items);
    if (day.dayNumber === dayNumber) return (position === null ? items : items.slice(0, position)).map((item) => item.place);
    return [...items.map((item) => item.place), day.accommodation];
  });
  return before.findLast((spot) => spot) ?? null;
}

/** The option closest to `point`; those without a known location are left out. */
export function nearestTo<T extends MaybePlaced>(options: readonly T[], point: Point): (T & Point) | null {
  let nearest: (T & Point) | null = null;
  let nearestKm = Number.POSITIVE_INFINITY;
  for (const option of options.filter(isPlaced)) {
    const km = distanceBetween(point, option);
    if (km < nearestKm) [nearest, nearestKm] = [option, km];
  }
  return nearest;
}

/** Where a day is: at its first place, else where the days before it ended, else where its night is spent, else at the first destination of the trip. */
export function placeOfDay({ days, destinations }: { days: readonly TripDay[]; destinations: readonly MaybePlaced[] }, dayNumber: number): Point | null {
  const day = days.find((other) => other.dayNumber === dayNumber);
  const first = inOrder(day?.items ?? []).find((item) => item.place)?.place;
  return first ?? lastPlaceBefore(days, dayNumber, 0) ?? day?.accommodation ?? destinations.find(isPlaced) ?? null;
}

/** The destination of the trip that a day is closest to; while nobody knows where the day is, the first one. */
export function destinationOfDay<T extends MaybePlaced>(trip: { days: readonly TripDay[]; destinations: readonly T[] }, dayNumber: number): T | null {
  const place = placeOfDay(trip, dayNumber);
  return (place && nearestTo(trip.destinations, place)) ?? trip.destinations[0] ?? null;
}

/** A saved place that is close to a free day; `savedId` is the id of the saving, not of the place. */
export type Suggestion = { savedId: string; place: TripPlace; distanceKm: number };

const SUGGESTED_WITHIN_KM = 60;
const SUGGESTIONS = 3;

/** Saved places for a free day: the nearest first, in a straight line, without what is already planned on any day. */
export function suggestionsFor(trip: { days: readonly TripDay[]; destinations: readonly MaybePlaced[] }, dayNumber: number, saved: readonly SavedPlace[]): Suggestion[] {
  const from = placeOfDay(trip, dayNumber);
  if (!from) return [];
  const planned = plannedDays(trip.days);
  return saved
    .flatMap(({ id, place }) => (place && !planned.has(place.id) ? [{ savedId: id, place, distanceKm: distanceBetween(from, place) }] : []))
    .filter(({ distanceKm }) => distanceKm <= SUGGESTED_WITHIN_KM)
    .sort((left, right) => left.distanceKm - right.distanceKm)
    .slice(0, SUGGESTIONS);
}

const SAME_WEATHER_KM = 15;

/** Where to ask for the weather of a place. Close to a destination of the trip it is that destination, so a whole stay asks once. */
export function weatherPoint(place: Point, destinations: readonly MaybePlaced[]): Point {
  const nearest = nearestTo(destinations, place);
  const { latitude, longitude } = nearest && distanceBetween(place, nearest) <= SAME_WEATHER_KM ? nearest : place;
  return { latitude, longitude };
}
