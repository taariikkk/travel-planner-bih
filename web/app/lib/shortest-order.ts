// Finds an order of a day with less travel, in straight lines. No runtime imports: node's test runner loads this file as it is.
import type { ItineraryItem } from "./api";
import type { LegMode } from "./day-schedule";

type Point = { latitude: number; longitude: number };
type Stop = Pick<ItineraryItem, "id" | "startTime" | "travelMode"> & { place: (Point & { id: string }) | null };
/** Where the day starts and ends, when that is known. */
type Nights = { from: Point | null; to: Point | null };
type Tools = { kmBetween(from: Point, to: Point): number; automaticMode(km: number): LegMode };

export type Travel = { walkKm: number; driveKm: number; effort: number };
export type OrderOffer = { itemIds: string[]; before: Travel; after: Travel };

/** Roughly minutes, with walking counted a little heavier: 15.6 a kilometre on foot, 1.3 by car and 2 for getting in and out. */
const WALK_EFFORT = 15.6;
const DRIVE_EFFORT = 1.3;
const DRIVE_START = 2;
/** Less than this is not worth another order. */
const MIN_GAIN = 1;

function travelBetween(from: Point, to: { place: Point; travelMode: LegMode | null }, tools: Tools): Travel {
  const km = tools.kmBetween(from, to.place);
  return (to.travelMode ?? tools.automaticMode(km)) === "walk"
    ? { walkKm: km, driveKm: 0, effort: km * WALK_EFFORT }
    : { walkKm: 0, driveKm: km, effort: km * DRIVE_EFFORT + DRIVE_START };
}

const hasPlace = <T extends Stop>(item: T): item is T & { place: Point & { id: string } } => item.place !== null;

const NOWHERE: Nights = { from: null, to: null };
/** The way to a hotel is always the automatic one. */
const hotelAt = (place: Point) => ({ place, travelMode: null });

function travelOf(items: readonly Stop[], tools: Tools, { from, to }: Nights): Travel {
  const stops = [...(from ? [hotelAt(from)] : []), ...items.filter(hasPlace), ...(to ? [hotelAt(to)] : [])];
  const total = { walkKm: 0, driveKm: 0, effort: 0 };
  for (const [index, stop] of stops.slice(1).entries()) {
    const leg = travelBetween(stops[index].place, stop, tools);
    total.walkKm += leg.walkKm;
    total.driveKm += leg.driveKm;
    total.effort += leg.effort;
  }
  return total;
}

/**
 * The order with the least effort, or null when there is nothing worth changing. The first place, items with a
 * fixed time and free items stay where they are; the rest trade their positions. The way back to the hotel counts too:
 * an order that is shorter only up to its last place would not be a shorter day.
 *
 * Works through sets of places already visited (Held-Karp): `cost[set * n + last]` is the least effort to have
 * visited `set`, ending at `last`. A full day has 14 places to order, so 2^14 sets of 14 numbers.
 */
export function shortestOrder(items: readonly Stop[], tools: Tools, nights: Nights = NOWHERE): OrderOffer | null {
  const stops = items.flatMap((item, index) => (hasPlace(item) ? [{ item, index }] : []));
  const movable = stops.flatMap(({ item }, stop) => (stop > 0 && item.startTime === null ? [stop] : []));
  const n = movable.length;
  if (n < 2) return null;

  const effort = (from: number, to: number) => travelBetween(stops[from].item.place, stops[to].item, tools).effort;
  // The places that stay put after each free position, up to the next one.
  const stay = movable.map((stop, slot) => {
    const next = movable[slot + 1] ?? stops.length;
    const [first, last] = [stop + 1, next - 1];
    if (first > last) return null;
    let inner = 0;
    for (let index = first; index < last; index += 1) inner += effort(index, index + 1);
    return { first, last, inner };
  });
  // From a place, straight to another one; and into a position, with all that stays put after it.
  const direct = new Float64Array(n * n);
  const onward = new Float64Array(n * n);
  const enter = new Float64Array(n * n);
  for (let slot = 0; slot < n; slot += 1) {
    const kept = stay[slot];
    for (let place = 0; place < n; place += 1) {
      direct[slot * n + place] = effort(movable[slot], movable[place]);
      onward[slot * n + place] = kept ? effort(kept.last, movable[place]) : 0;
      enter[slot * n + place] = kept ? effort(movable[place], kept.first) + kept.inner : 0;
    }
  }

  // Into the last position, unless something stays put after it: from there the traveller goes home.
  if (nights.to && stay[n - 1] === null) {
    const home = hotelAt(nights.to);
    for (let place = 0; place < n; place += 1) enter[(n - 1) * n + place] += travelBetween(stops[movable[place]].item.place, home, tools).effort;
  }

  const sets = 1 << n;
  const cost = new Float64Array(sets * n).fill(Number.POSITIVE_INFINITY);
  const cameFrom = new Int8Array(sets * n).fill(-1);
  const sizes = new Uint8Array(sets);
  for (let place = 0; place < n; place += 1) cost[(1 << place) * n + place] = effort(movable[0] - 1, movable[place]) + enter[place];
  for (let set = 1; set < sets; set += 1) {
    const slot = sizes[set] = sizes[set >> 1] + (set & 1);
    if (slot === n) continue;
    const kept = stay[slot - 1] !== null;
    for (let last = 0; last < n; last += 1) {
      const soFar = cost[set * n + last];
      if (soFar === Number.POSITIVE_INFINITY) continue;
      for (let place = 0; place < n; place += 1) {
        if (set & (1 << place)) continue;
        const total = soFar + (kept ? onward[(slot - 1) * n + place] : direct[last * n + place]) + enter[slot * n + place];
        const next = (set | (1 << place)) * n + place;
        if (total < cost[next]) {
          cost[next] = total;
          cameFrom[next] = last;
        }
      }
    }
  }

  const all = sets - 1;
  let last = 0;
  for (let place = 1; place < n; place += 1) if (cost[all * n + place] < cost[all * n + last]) last = place;
  const ordered = [...items];
  for (let set = all, slot = n - 1; slot >= 0; slot -= 1) {
    ordered[stops[movable[slot]].index] = stops[movable[last]].item;
    const previous = cameFrom[set * n + last];
    set ^= 1 << last;
    last = previous;
  }

  const [before, after] = [travelOf(items, tools, nights), travelOf(ordered, tools, nights)];
  return before.effort - after.effort < MIN_GAIN ? null : { itemIds: ordered.map((item) => item.id), before, after };
}
