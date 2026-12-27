"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { type ReactNode, useMemo, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { DayBridge } from "../components/trips/day-bridge";
import { choiceDays, isRange } from "../lib/calendar";
import { plannedDays } from "../lib/dashboard";
import { text } from "../lib/i18n";
import styles from "./first-trip.module.css";
import { PlacesMap } from "./places-map";
import type { SearchTarget, TripSearchState } from "./use-trip-search";

type Props = {
  search: TripSearchState;
  curated: readonly SearchTarget[];
  /** There were trips before, they are only over. */
  again: boolean;
  /** The field itself, which this screen puts beside the map. */
  children: ReactNode;
};

/** Nothing ahead yet: a large question, the places to start with on the map, and the bed where the bridge will rise. */
export function FirstTrip({ search, curated, again, children }: Props) {
  const labels = text[useLanguage()].dashboard;
  const reduce = useReducedMotion();
  const [over, setOver] = useState<string | null>(null);
  const { when, where } = search;
  /** The calendar covers the bed, so the bridge waits until it is gone. */
  const [settled, setSettled] = useState(when);
  if (settled !== when && search.panel !== "calendar") setSettled(when);

  const days = useMemo(() => plannedDays(settled), [settled]);
  const places = useMemo(() => curated.map((place) => ({ ...place, major: true })), [curated]);
  const length = choiceDays(settled);

  return (
    <section aria-labelledby="first-trip">
      <div className={styles.first}>
        <div className={styles.words}>
          <h2 id="first-trip" className={styles.title}>
            <span className={tok.lineMask}>
              <motion.span className={tok.line} initial={reduce ? false : { y: LINE_HIDDEN }} animate={{ y: "0%" }} transition={{ duration: 1.1, delay: 0.08, ease: easeOutExpo }}>
                {again ? labels.first.again : labels.first.title}
              </motion.span>
            </span>
          </h2>
          <p className={styles.lead}>{labels.first.lead}</p>
          {children}
          <p className={styles.hint}>{labels.first.hint} <Link href="/recommendations">{labels.first.recommendations}</Link></p>
        </div>

        <div className={styles.map}>
          <PlacesMap
            places={places} activeId={over ?? where?.id ?? null} onActive={setOver} label={labels.first.map}
            onPick={(id) => {
              const place = curated.find((one) => one.id === id);
              if (place) search.choose(place);
            }}
          />
        </div>
      </div>

      <div className={styles.bridge} data-set={length > 0 || undefined}>
        <DayBridge days={days} selected={null} tripKey={settled === null ? "none" : isRange(settled) ? `${settled.start} ${length}` : String(length)} />
        <p role="status">{length > 0 ? labels.calendar.length(length) : labels.first.waiting}</p>
      </div>
    </section>
  );
}
