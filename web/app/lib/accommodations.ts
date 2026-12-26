// "Where to stay": one price scale for every object, the limit on it, the filters and the order.
// No runtime imports: node's test runner loads this file as it is.
import type { MapPoint } from "../destinations/[slug]/types";
import type { Accommodation, AccommodationType } from "./api";

/** Where "Where to stay" stands on the destination page, for links from other destinations. */
export const STAYS_ANCHOR = "smjestaj";

/** In the order the filters show them. */
export const ACCOMMODATION_TYPES: readonly AccommodationType[] = ["hotel", "guesthouse", "hostel", "apartment", "chalet"];

export type StaySort = "distance" | "price";
/** `limitKm` is the most a night may cost; null is no limit. */
export type StayFilter = { type: AccommodationType | "all"; limitKm: number | null };
export type PriceScale = { minKm: number; maxKm: number };

type Priced = { pricePerNight: Pick<Accommodation["pricePerNight"], "minKm" | "maxKm"> };

/* ---------- The scale ---------- */

const LOWEST_KM = 10;
/** The ends are at least this far apart, so a single price does not fill the whole scale. */
const MIN_RATIO = 1.5;
/** The share of the scale that two labels need between them. */
const TICK_ROOM = 0.16;
const MAX_TICKS = 5;

/** How far apart the round prices are around `km`. */
const stepAt = (km: number) => (km < 200 ? 10 : km < 400 ? 20 : km < 1000 ? 50 : 100);
const roundDown = (km: number) => Math.max(LOWEST_KM, Math.floor(km / stepAt(km)) * stepAt(km));
const roundUp = (km: number) => Math.max(LOWEST_KM, Math.ceil(km / stepAt(km)) * stepAt(km));
const stepUp = (km: number) => km + stepAt(km);
const stepDown = (km: number) => roundDown(km - 1);

/** From a round price under the cheapest night to one over the dearest. `stays` must not be empty. */
export function priceScale(stays: readonly Priced[]): PriceScale {
  let minKm = roundDown(Math.min(...stays.map(({ pricePerNight }) => pricePerNight.minKm)));
  let maxKm = roundUp(Math.max(...stays.map(({ pricePerNight }) => pricePerNight.maxKm)));
  while (maxKm / minKm < MIN_RATIO) {
    minKm = stepDown(minKm);
    maxKm = stepUp(maxKm);
  }
  return { minKm, maxKm };
}

/**
 * Where a price stands, 0 to 1. The scale is logarithmic: most prices are at its cheap end, and on an even one they
 * would share a few pixels.
 */
export function scalePosition({ minKm, maxKm }: PriceScale, km: number): number {
  const position = Math.log(km / minKm) / Math.log(maxKm / minKm);
  return Math.min(1, Math.max(0, position));
}

/** The round prices on a scale, both ends included. */
function roundPrices({ minKm, maxKm }: PriceScale): number[] {
  const prices: number[] = [];
  for (let km = minKm; km < maxKm; km = stepUp(km)) prices.push(km);
  return [...prices, maxKm];
}

/** The labelled prices: 50, 100, 200, 400… where they fit, then the roundest ones that have room left. */
export function scaleTicks(scale: PriceScale): number[] {
  const doubles = (km: number) => Number.isInteger(Math.log2(km / 25));
  const roundness = (km: number) => (doubles(km) ? 0 : km % 100 === 0 ? 1 : km % 50 === 0 ? 2 : 3);
  const ticks: number[] = [];
  for (const km of roundPrices(scale).sort((left, right) => roundness(left) - roundness(right) || left - right)) {
    const free = ticks.every((tick) => Math.abs(scalePosition(scale, tick) - scalePosition(scale, km)) >= TICK_ROOM);
    if (free && ticks.length < MAX_TICKS) ticks.push(km);
  }
  return ticks.sort((left, right) => left - right);
}

/* ---------- The limit ---------- */

/** Where the limit can stand: never under the cheapest night, and the last step is no limit. */
export function limitNotches(stays: readonly Priced[]): number[] {
  const cheapest = Math.min(...stays.map(({ pricePerNight }) => pricePerNight.minKm));
  return roundPrices(priceScale(stays)).filter((km) => km >= cheapest);
}

/**
 * The limit after its handle moved to `position`. A drag lands on the nearest round price; a key press is often smaller
 * than the way to the next one, so it moves at least one step.
 */
export function moveLimit(stays: readonly Priced[], currentKm: number | null, position: number, dragged: boolean): number | null {
  const scale = priceScale(stays);
  const notches = limitNotches(stays);
  const last = notches.length - 1;
  const away = (km: number) => Math.abs(scalePosition(scale, km) - position);
  let index = notches.reduce((best, km, candidate) => (away(km) < away(notches[best]) ? candidate : best), 0);
  const current = currentKm === null ? last : notches.indexOf(currentKm);
  if (!dragged && index === current) {
    index = Math.min(last, Math.max(0, index + Math.sign(position - scalePosition(scale, notches[index]))));
  }
  return index === last ? null : notches[index];
}

/* ---------- The list ---------- */

/** A stay passes when it has nights at the limit or under it, also when its dearest ones cost more. */
export function filterStays<Stay extends Priced & { type: string }>(stays: readonly Stay[], { type, limitKm }: StayFilter): Stay[] {
  return stays.filter((stay) => (type === "all" || stay.type === type) && (limitKm === null || stay.pricePerNight.minKm <= limitKm));
}

export function sortStays(stays: readonly Accommodation[], by: StaySort): Accommodation[] {
  const byPrice = (left: Accommodation, right: Accommodation) =>
    left.pricePerNight.minKm - right.pricePerNight.minKm || left.pricePerNight.maxKm - right.pricePerNight.maxKm;
  const far = (stay: Accommodation) => stay.distanceKm ?? Number.MAX_VALUE;
  return [...stays].sort((left, right) =>
    (by === "distance" ? far(left) - far(right) : 0) || byPrice(left, right) || left.name.localeCompare(right.name, "bs"));
}

export function countTypes(stays: readonly { type: string }[]): { type: AccommodationType; count: number }[] {
  return ACCOMMODATION_TYPES
    .map((type) => ({ type, count: stays.filter((stay) => stay.type === type).length }))
    .filter(({ count }) => count > 0);
}

/** Checked more than six months before `today`; both are "YYYY-MM-DD". */
export function isPriceOld(checkedOn: string, today: string): boolean {
  const [year, month, day] = today.split("-").map(Number);
  const months = year * 12 + (month - 1) - 6;
  const two = (value: number) => String(value).padStart(2, "0");
  // 31 June is not a date, but it still sorts between 30 June and 1 July.
  return checkedOn < `${Math.floor(months / 12)}-${two((months % 12) + 1)}-${two(day)}`;
}

export function stayPoints(stays: readonly Accommodation[], label: (fromKm: number) => string): MapPoint[] {
  return stays.map(({ id, name, latitude, longitude, pricePerNight }) =>
    ({ id, name, category: "accommodation", latitude, longitude, label: label(pricePerNight.minKm) }));
}
