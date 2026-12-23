"use client";

import Link from "next/link";
import { useLanguage } from "../components/language-provider";
import { TripArch } from "../components/trips/trip-arch";
import type { TripSummary } from "../lib/api";
import { formatTripDates, text } from "../lib/i18n";
import styles from "./trips.module.css";

/** One trip of the list. The title link covers the whole row; the photo credit sits above it. */
export function TripRow({ trip }: { trip: TripSummary }) {
  const language = useLanguage();
  const labels = text[language].trips;
  const places = trip.destinations.map((destination) => destination.name).join(" · ");

  return (
    <article className={styles.row}>
      <div className={styles.rowBody}>
        <h3 className={styles.rowTitle}>
          <Link href={`/trips/${trip.id}`} className={styles.rowLink}><span>{trip.title}</span></Link>
        </h3>
        <p className={styles.rowDates}>{formatTripDates(trip.startDate, trip.endDate, trip.dayCount, language)}</p>
        <p className={styles.rowPlaces} data-empty={places ? undefined : ""}>{places || labels.noDestinations}</p>
        <p className={styles.rowTravelers}>{labels.travelers(trip.travelers)}</p>
      </div>
      <TripArch destination={trip.destinations[0]} sizes="(min-width: 720px) 300px, 92vw" className={styles.rowArch} />
    </article>
  );
}
