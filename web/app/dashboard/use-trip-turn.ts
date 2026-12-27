import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { TripDetails } from "../lib/api";

/** How long the bridge needs to go under before another one may rise. */
const TURN_MS = 300;

export type OpenTrip = { trip: TripDetails; dayNumber: number; money: { plannedKm: number | null; totalKm: number } };

/**
 * The trip on the screen. When another one takes its place, the old one stays until its bridge is under the water;
 * `leaving` is true from the moment the other one was asked for.
 */
export function useTripTurn(next: OpenTrip, opening: boolean): OpenTrip & { leaving: boolean } {
  const still = useReducedMotion() ?? false;
  const [shown, setShown] = useState(next);
  const changes = shown.trip.id !== next.trip.id;
  if (!changes && (shown.trip !== next.trip || shown.dayNumber !== next.dayNumber || shown.money.totalKm !== next.money.totalKm || shown.money.plannedKm !== next.money.plannedKm)) setShown(next);
  const leaving = changes || opening;
  const since = useRef(0);

  useEffect(() => {
    if (leaving) since.current = performance.now();
  }, [leaving]);

  const { trip, dayNumber, money: { plannedKm, totalKm } } = next;
  useEffect(() => {
    if (!changes) return;
    const wait = still ? 0 : Math.max(0, TURN_MS - (performance.now() - since.current));
    const timer = window.setTimeout(() => setShown({ trip, dayNumber, money: { plannedKm, totalKm } }), wait);
    return () => window.clearTimeout(timer);
  }, [changes, dayNumber, plannedKm, still, totalKm, trip]);

  return { ...(changes ? shown : next), leaving };
}
