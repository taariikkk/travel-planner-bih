"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../components/language-provider";
import { Arrow } from "../components/tok/arrow";
import { MagneticButton, MagneticLink } from "../components/tok/magnetic-link";
import tok from "../components/tok/tok.module.css";
import { TripStage } from "../components/trips/trip-stage";
import { directionsUrl } from "../destinations/[slug]/place-links";
import type { TripDetails } from "../lib/api";
import { nextStop, type TripTiming } from "../lib/dashboard";
import { text } from "../lib/i18n";
import { formatClock, itemName } from "../lib/itinerary";
import { useSarajevoMinutes } from "../trips/[id]/use-sarajevo-now";
import styles from "./trip-scene.module.css";

type Props = {
  trip: TripDetails;
  timing: TripTiming;
  /** Nothing is missing. */
  ready: boolean;
  dayNumber: number;
  titleId: string;
  /** Another trip is on its way, so this one steps back. */
  leaving: boolean;
  onSetDates(): void;
  onShare(): void;
  /** The bridge. */
  children: ReactNode;
};

/** The trip of the overview: how it is doing, its bridge, and the ways into it. */
export function TripScene({ trip, timing, ready, dayNumber, titleId, leaving, onSetDates, onShare, children }: Props) {
  const labels = text[useLanguage()].dashboard;
  return (
    <TripStage
      trip={trip} dayNumber={dayNumber} titleId={titleId} leaving={leaving}
      status={(
        <p className={styles.status}>
          {(timing.kind === "upcoming" || timing.kind === "current") && <span className={styles.you} aria-hidden="true" />}
          {labels.status(timing, trip.dayCount, ready)}
        </p>
      )}
      actions={<TripActions trip={trip} timing={timing} onSetDates={onSetDates} onShare={onShare} />}
    >
      {children}
    </TripStage>
  );
}

/** Apart from the rest, because the next stop is looked for every minute. */
function TripActions({ trip, timing, onSetDates, onShare }: Pick<Props, "trip" | "timing" | "onSetDates" | "onShare">) {
  const { dashboard: labels, trips } = text[useLanguage()];
  const minutes = useSarajevoMinutes();
  const next = timing.kind === "current" ? nextStop(trip.days[timing.currentDay - 1], minutes) : null;
  const main = timing.kind === "undated"
    ? <MagneticButton aria-haspopup="dialog" onClick={onSetDates}>{labels.setDates}</MagneticButton>
    : next?.place && (
      <a className={tok.primary} href={directionsUrl(next.place.latitude, next.place.longitude)} target="_blank" rel="noopener noreferrer">
        <span className={tok.buttonLabel}>{labels.directions}</span>
        <span className={tok.buttonIcon}><Arrow size={18} /></span>
      </a>
    );

  return (
    <>
      {next && <p className={styles.next}>{labels.nextStop(formatClock(next.startTime))} <b>{itemName(next)}</b></p>}
      <div className={styles.actions}>
        {main}
        <MagneticLink href={`/trips/${encodeURIComponent(trip.id)}`} variant={main ? "ghost" : "primary"}>{labels.openTrip}</MagneticLink>
        <MagneticButton variant="ghost" aria-haspopup="dialog" onClick={onShare}>{trips.share.open}</MagneticButton>
      </div>
    </>
  );
}
