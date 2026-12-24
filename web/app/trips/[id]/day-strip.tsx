"use client";

import { useReducedMotion } from "motion/react";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import type { TripDay } from "../../lib/api";
import { formatDayDate, text } from "../../lib/i18n";
import styles from "./itinerary.module.css";

export const dayElementId = (dayNumber: number, part?: "title" | "add") => (part ? `day-${dayNumber}-${part}` : `day-${dayNumber}`);

/** The part of the screen that counts as "being read": a band in its upper half. */
const READING_BAND = "-30% 0px -55% 0px";

/** The first day inside the reading band, or the day that was chosen until the traveller scrolls on. */
function useDayBeingRead(dayCount: number) {
  const [active, setActive] = useState(1);
  /** The last days may be too short to reach the band, so a chosen day must not depend on where it stops. */
  const chosen = useRef(false);

  useEffect(() => {
    const letGo = () => { chosen.current = false; };
    const events = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    for (const name of events) window.addEventListener(name, letGo, { passive: true });
    return () => { for (const name of events) window.removeEventListener(name, letGo); };
  }, []);

  useEffect(() => {
    const inBand = new Set<number>();
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const dayNumber = Number((target as HTMLElement).dataset.day);
        if (isIntersecting) inBand.add(dayNumber);
        else inBand.delete(dayNumber);
      }
      if (inBand.size > 0 && !chosen.current) setActive(Math.min(...inBand));
    }, { rootMargin: READING_BAND });
    for (let dayNumber = 1; dayNumber <= dayCount; dayNumber += 1) {
      const section = document.getElementById(dayElementId(dayNumber));
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [dayCount]);
  function choose(dayNumber: number) {
    chosen.current = true;
    setActive(dayNumber);
  }
  return [Math.min(active, dayCount), choose] as const;
}

/** Every day of the trip on one line: which one is on screen, which ones have plans, and a way to each. */
export function DayStrip({ days }: { days: readonly TripDay[] }) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const reduce = useReducedMotion();
  const trackRef = useRef<HTMLOListElement>(null);
  const [active, choose] = useDayBeingRead(days.length);

  // Up to 30 days do not fit: the one being read stays in view. Only the strip scrolls, never the page.
  useEffect(() => {
    const track = trackRef.current;
    const entry = track?.children[active - 1];
    if (!track || !(entry instanceof HTMLElement)) return;
    track.scrollLeft = entry.offsetLeft - (track.clientWidth - entry.offsetWidth) / 2;
    track.scrollTop = entry.offsetTop - (track.clientHeight - entry.offsetHeight) / 2;
  }, [active]);

  function goTo(event: MouseEvent, dayNumber: number) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    document.getElementById(dayElementId(dayNumber))?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    document.getElementById(dayElementId(dayNumber, "title"))?.focus({ preventScroll: true });
    choose(dayNumber);
  }

  return (
    <nav className={styles.strip} aria-label={labels.days}>
      <ol ref={trackRef} className={styles.stripTrack}>
        {days.map((day) => (
          <li key={day.id}>
            <a
              href={`#${dayElementId(day.dayNumber)}`} className={styles.stripDay} aria-current={day.dayNumber === active ? "true" : undefined}
              data-planned={day.items.length > 0 || undefined} onClick={(event) => goTo(event, day.dayNumber)}
            >
              <span className={styles.stripName}>{labels.day(day.dayNumber)}</span>
              {day.date && <span className={styles.stripDate}>{formatDayDate(day.date, language)}</span>}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
