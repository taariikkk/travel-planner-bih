"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../../components/language-provider";
import { MagneticLink } from "../../components/tok/magnetic-link";
import { text } from "../../lib/i18n";
import styles from "./trip.module.css";

/** What stands in place of a trip, or of its budget, that cannot be shown. */
export function TripState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={styles.state}>
      <div className={styles.stateCopy}>
        {/* The alert wraps the heading: a role on the heading itself would replace it. */}
        <div role="alert"><h1>{title}</h1></div>
        {children}
      </div>
    </main>
  );
}

export function MissingTrip() {
  const labels = text[useLanguage()].trips.details;
  return <TripState title={labels.notFound}><MagneticLink href="/trips">{labels.back}</MagneticLink></TripState>;
}
