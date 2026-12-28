"use client";

import { useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { MagneticButton, MagneticLink } from "../../components/tok/magnetic-link";
import { DayBridge } from "../../components/trips/day-bridge";
import { TripStage } from "../../components/trips/trip-stage";
import { directionsUrl } from "../../destinations/[slug]/place-links";
import { apiFetch, type TripDay } from "../../lib/api";
import { bridgeDays, tripTiming } from "../../lib/dashboard";
import { formatLongDay, formatPlaceCategory, text } from "../../lib/i18n";
import { destinationOfDay, formatClock, formatDuration, itemName } from "../../lib/itinerary";
import { type OpenedLink, openSharedTrip, type TripView } from "../../lib/shared-trip";
import { useSarajevoToday } from "../../trips/[id]/use-sarajevo-now";
import styles from "./shared-trip.module.css";

/** Asks for the trip of a link and says so when there is none. */
export function SharedTrip({ token }: { token: string }) {
  const labels = text[useLanguage()].shared;
  const [opened, setOpened] = useState<OpenedLink | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    openSharedTrip(token, apiFetch, controller.signal)
      .then((answer) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        setOpened(answer);
      })
      .catch((error: unknown) => { if (!controller.signal.aborted) throw error; });
    return () => controller.abort();
  }, [attempt, token]);

  if (!opened) return <main className={styles.page}><p role="status" className={styles.waiting}>{labels.loading}</p></main>;
  if (opened.kind === "open") return <Journey trip={opened.trip} />;

  const [title, words] = {
    gone: [labels.goneTitle, labels.goneText], busy: [labels.busyTitle, labels.busyText], error: [labels.errorTitle, labels.errorText],
  }[opened.kind];
  return (
    <main className={styles.page}>
      <section className={styles.failure} role="alert">
        <h1>{title}</h1>
        <p>{words}</p>
        {opened.kind !== "gone" && (
          <MagneticButton variant="ghost" pending={retrying} onClick={() => { setRetrying(true); setAttempt((current) => current + 1); }}>{labels.retry}</MagneticButton>
        )}
      </section>
      <OwnPlan />
    </main>
  );
}

/** The trip as a bridge without water and without the light of the traveller, and all of its days under it. */
function Journey({ trip }: { trip: TripView }) {
  const labels = text[useLanguage()].shared;
  const still = useReducedMotion() ?? false;
  const id = useId();
  const today = useSarajevoToday();
  const [dayNumber, setDayNumber] = useState(() => {
    const timing = tripTiming(trip, today);
    return timing.kind === "current" ? timing.currentDay : 1;
  });
  const days = useMemo(() => bridgeDays(trip, null), [trip]);
  const headingId = (day: number) => `${id}-day-${day}`;

  function goTo(day: number) {
    setDayNumber(day);
    const heading = document.getElementById(headingId(day));
    heading?.closest("li")?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    heading?.focus({ preventScroll: true });
  }

  return (
    <main className={styles.page}>
      <section aria-labelledby={`${id}-title`}>
        <TripStage trip={trip} dayNumber={dayNumber} titleId={`${id}-title`} heading="h1">
          <DayBridge days={days} selected={dayNumber} onSelect={goTo} label={labels.days} tripKey="shared" rises />
        </TripStage>
      </section>
      <ol className={styles.days} aria-label={labels.days}>
        {trip.days.map((day) => (
          <Day
            key={day.id} day={day} place={destinationOfDay(trip, day.dayNumber)?.name ?? null} chosen={day.dayNumber === dayNumber} headingId={headingId(day.dayNumber)}
          />
        ))}
      </ol>
      {trip.days.some(({ items }) => items.some(({ place }) => place)) && (
        <p className={styles.source}><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></p>
      )}
      <OwnPlan />
    </main>
  );
}

type DayProps = { day: TripDay; /** The destination it is spent in. */ place: string | null; chosen: boolean; headingId: string };

function Day({ day: { dayNumber, date, accommodation, items }, place, chosen, headingId }: DayProps) {
  const language = useLanguage();
  const labels = text[language].shared;
  return (
    <li className={styles.day} data-on={chosen || undefined}>
      <div>
        <h2 id={headingId} tabIndex={-1} className={styles.dayTitle}>{date ? formatLongDay(date, language) : labels.day(dayNumber)}</h2>
        {place && <p className={styles.dayPlace}>{place}</p>}
        {accommodation && (
          <p className={styles.night}>
            <span className={styles.window} aria-hidden="true" />
            <span>{labels.night} <b>{accommodation.name}</b></span>
            <Directions to={accommodation} />
          </p>
        )}
      </div>
      {items.length === 0 ? <p className={styles.free}>{labels.free}</p> : (
        <ol className={styles.stops}>
          {items.map((item) => {
            const what = [item.place && formatPlaceCategory(item.place.category, language), item.durationMinutes && formatDuration(item.durationMinutes)].filter(Boolean).join(", ");
            return (
              <li key={item.id} className={styles.stop} data-free={item.place ? undefined : ""}>
                <span className={styles.time}>{formatClock(item.startTime)}</span>
                <span className={styles.what}><b>{itemName(item)}</b>{what && <small>{what}</small>}</span>
                {item.place && <Directions to={item.place} />}
              </li>
            );
          })}
        </ol>
      )}
    </li>
  );
}

function Directions({ to }: { to: { name: string; latitude: number; longitude: number } }): ReactNode {
  const labels = text[useLanguage()].shared;
  return (
    <a className={styles.directions} href={directionsUrl(to.latitude, to.longitude)} target="_blank" rel="noreferrer" aria-label={labels.directionsTo(to.name)}>
      {labels.directions}
    </a>
  );
}

function OwnPlan() {
  const labels = text[useLanguage()].shared;
  const signedIn = useAuth().status === "authenticated";
  return (
    <section className={styles.own}>
      <h2>{labels.ownTitle}</h2>
      <p>{labels.ownText}</p>
      <MagneticLink href={signedIn ? "/dashboard" : "/register"}>{signedIn ? labels.overview : labels.register}</MagneticLink>
    </section>
  );
}
