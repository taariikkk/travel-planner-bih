import { useEffect, useRef, useState } from "react";
import { observeDays } from "./use-days-on-screen";

/** The part of the screen that counts as "being read": a band in its upper half. */
const READING_BAND = "-30% 0px -55% 0px";
/** A day that is only passed on the way to another one does not move the map. */
const SETTLE_MS = 220;

type Options = {
  /** False while the list is covered. */
  watching: boolean;
  /** False while an item is held: the map stays on its day. */
  settling: boolean;
};

/**
 * `active` is the first day inside the reading band, or the day that was chosen until the traveller scrolls on.
 * `settled` is the day of the map: the same one a moment later, and at once when it was chosen.
 */
export function useDayBeingRead(dayCount: number, { watching, settling }: Options) {
  const [active, setActive] = useState(1);
  const [settled, setSettled] = useState(1);
  /** The last days may be too short to reach the band, so a chosen day must not depend on where it stops. */
  const chosen = useRef(false);

  useEffect(() => {
    const letGo = () => { chosen.current = false; };
    const events = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    for (const name of events) window.addEventListener(name, letGo, { passive: true });
    return () => { for (const name of events) window.removeEventListener(name, letGo); };
  }, []);

  useEffect(() => {
    if (!watching) return;
    return observeDays(dayCount, READING_BAND, ([first]) => {
      if (first !== undefined && !chosen.current) setActive(first);
    });
  }, [dayCount, watching]);

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setSettled(active), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [active, settling]);

  function choose(dayNumber: number) {
    chosen.current = true;
    setActive(dayNumber);
    setSettled(dayNumber);
  }

  return { active: Math.min(active, dayCount), settled: Math.min(settled, dayCount), choose };
}
