import { useSyncExternalStore } from "react";
import { sarajevoNow } from "../../lib/day-light";

const TICK_MS = 15_000;

function subscribe(onTick: () => void): () => void {
  const timer = window.setInterval(onTick, TICK_MS);
  // A phone that is taken out of the pocket shows the right minute at once.
  document.addEventListener("visibilitychange", onTick);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onTick);
  };
}

const date = () => sarajevoNow(new Date()).date;
const minutes = () => sarajevoNow(new Date()).minutes;

/** Today in Bosnia and Herzegovina. Renders again only when the day changes. */
export function useSarajevoToday(): string {
  return useSyncExternalStore(subscribe, date, date);
}

/** Minutes after midnight there. Renders every minute, so it belongs in the smallest part that shows it. */
export function useSarajevoMinutes(): number {
  return useSyncExternalStore(subscribe, minutes, minutes);
}
