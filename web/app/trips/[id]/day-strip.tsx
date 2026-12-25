"use client";

import { type MouseEvent, useEffect, useRef } from "react";
import { useLanguage } from "../../components/language-provider";
import type { TripDay } from "../../lib/api";
import { formatDayDate, text } from "../../lib/i18n";
import { dayElementId } from "./use-days-on-screen";
import styles from "./itinerary.module.css";

type Props = {
  days: readonly TripDay[];
  /** The day being read, or on the map the day it shows. */
  active: number;
  onChoose(dayNumber: number): void;
  /** Over the open map a day is something to show, not a place on the page to go to. */
  inMap?: boolean;
};

/** Every day of the trip on one line: which one is shown, which ones have plans, and a way to each. */
export function DayStrip({ days, active, onChoose, inMap = false }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const trackRef = useRef<HTMLOListElement>(null);

  // Up to 30 days do not fit: the active one stays in view. Only the strip scrolls, never the page.
  useEffect(() => {
    const track = trackRef.current;
    const entry = track?.children[active - 1];
    if (track && entry instanceof HTMLElement) track.scrollLeft = entry.offsetLeft - (track.clientWidth - entry.offsetWidth) / 2;
  }, [active]);

  function follow(event: MouseEvent, dayNumber: number) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onChoose(dayNumber);
  }

  return (
    <nav className={inMap ? styles.mapStrip : styles.strip} aria-label={labels.days}>
      <ol ref={trackRef} className={styles.stripTrack}>
        {days.map((day) => {
          const { dayNumber } = day;
          const shared = { className: styles.stripDay, "aria-current": dayNumber === active ? "true" as const : undefined, "data-planned": day.items.length > 0 || undefined };
          const name = (
            <>
              <span className={styles.stripName}>{labels.day(dayNumber)}</span>
              {day.date && <span className={styles.stripDate}>{formatDayDate(day.date, language)}</span>}
            </>
          );
          return (
            <li key={day.id}>
              {inMap
                ? <button type="button" {...shared} onClick={() => onChoose(dayNumber)}>{name}</button>
                : <a href={`#${dayElementId(dayNumber)}`} {...shared} onClick={(event) => follow(event, dayNumber)}>{name}</a>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
