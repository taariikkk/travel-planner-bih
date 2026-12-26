// What a stay adds to the budget of a trip. No runtime imports: node's test runner loads this file as it is.
import type { Accommodation, TripSummary } from "./api";

/** A trip has at most 30 days, and the night before it may be spent there too. Every traveller may want a room. */
export const STAY_LIMITS = { nights: 30, rooms: 20 } as const;

const PEOPLE_IN_ROOM = 2;

type NightPrice = Pick<Accommodation["pricePerNight"], "minKm" | "maxKm">;
type StayingTrip = Pick<TripSummary, "dayCount"> & { destinations: readonly { id: string }[] };

/** Every night of a trip that goes nowhere else. How several destinations share the nights is not known, so then it is one. */
export function suggestNights({ dayCount, destinations }: StayingTrip, destinationId: string): number {
  return destinations.every(({ id }) => id === destinationId) ? Math.max(1, dayCount - 1) : 1;
}

/** The prices are for a room for two. */
export function suggestRooms(travelers: number): number {
  return Math.ceil(travelers / PEOPLE_IN_ROOM);
}

/** Counted in fening, since sums of decimals drift. The middle of the range is only a start for the real price. */
export function stayCost({ minKm, maxKm }: NightPrice, nights: number, rooms: number) {
  const [min, max] = [minKm, maxKm].map((km) => Math.round(km * 100) * nights * rooms);
  return { minKm: min / 100, maxKm: max / 100, suggestedKm: Math.round((min + max) / 2) / 100 };
}

/** "Hotel Story, 3 noći", for the list of expenses. A long name is cut, so that what follows it stays whole. */
export function stayDescription(name: string, parts: readonly string[], maxLength: number): string {
  const rest = ["", ...parts].join(", ");
  if (name.length + rest.length <= maxLength) return `${name}${rest}`;
  let cut = "";
  // By characters, not by units: half an emoji is not text.
  for (const character of name) {
    if (cut.length + character.length + 1 + rest.length > maxLength) break;
    cut += character;
  }
  return `${cut.trimEnd()}…${rest}`;
}
