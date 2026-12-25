"use client";

import { type RefObject, useEffect, useEffectEvent, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { MagneticButton } from "../../components/tok/magnetic-link";
import type { TripDetails, TripSummary } from "../../lib/api";
import { formatTripDates, formatTripDay, text } from "../../lib/i18n";
import { dayChoices } from "../../lib/itinerary";
import { tripsAhead } from "../../lib/trips";
import { addPlaceToDay, getTrip, useSessionExpiry } from "../../trips/trip-api";
import { type PlannedDestination, TripChooser } from "./trip-chooser";
import styles from "./add-to-plan.module.css";

export type PlannedPlace = { id: string; name: string };

type Props = {
  place: PlannedPlace;
  destination: PlannedDestination;
  /** Where the last place went: the next one most likely goes to the same trip. */
  lastTrip: TripSummary | null;
  titleId: string;
  busyRef: RefObject<boolean>;
  onClose(): void;
  onAdded(trip: TripSummary, dayNumber: number): void;
};

const offerAll = (trips: readonly TripSummary[], today: string) => tripsAhead(trips, today).map((trip) => ({ trip, state: "available" as const }));

/** First the trip, then one of its days. */
export function AddToDay({ place, destination, lastTrip, titleId, busyRef, onClose, onAdded }: Props) {
  const labels = text[useLanguage()].trips.add;
  const [trip, setTrip] = useState(lastTrip);
  /** Null until the traveller comes back from the days of a trip, and then why. */
  const [returned, setReturned] = useState<string | null>(null);

  function backToTrips(reason: string) {
    setReturned(reason);
    setTrip(null);
  }

  if (trip) {
    return (
      <DayChooser
        trip={trip} place={place} returnTo={`/destinations/${destination.slug}`} titleId={titleId} busyRef={busyRef}
        onOther={() => backToTrips("")} onGone={() => backToTrips(labels.gone)} onAdded={onAdded}
      />
    );
  }
  return (
    <TripChooser
      title={labels.title(place.name)} titleId={titleId} destination={destination} busyRef={busyRef}
      choose={offerAll} skipOnly={returned === null} notice={returned ?? ""}
      onPick={async (picked) => { setTrip(picked); return null; }} onCreated={setTrip} onClose={onClose}
    />
  );
}

type DayProps = {
  trip: TripSummary;
  place: PlannedPlace;
  returnTo: string;
  titleId: string;
  busyRef: RefObject<boolean>;
  onOther(): void;
  /** The trip was deleted in the meantime. */
  onGone(): void;
  onAdded(trip: TripSummary, dayNumber: number): void;
};
type Load = { status: "loading" | "error" } | { status: "ready"; trip: TripDetails };

function DayChooser({ trip, place, returnTo, titleId, busyRef, onOther, onGone, onAdded }: DayProps) {
  const language = useLanguage();
  const labels = text[language].trips;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(returnTo);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [addingTo, setAddingTo] = useState<number | null>(null);
  const [error, setError] = useState("");

  const onSessionExpired = useEffectEvent(expireSession);
  const onMissing = useEffectEvent(onGone);

  useEffect(() => {
    if (!token) return onSessionExpired();
    const controller = new AbortController();
    getTrip(token, trip.id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        if (result.ok) setLoad({ status: "ready", trip: result.data });
        else if (result.problem.kind === "session") onSessionExpired();
        else if (result.problem.kind === "not-found") onMissing();
        else setLoad({ status: "error" });
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) throw reason;
      });
    return () => controller.abort();
  }, [attempt, token, trip.id]);

  // At once, because the list of trips that had the focus is gone, and again with the days: a dialog that has just
  // opened gives the focus to its first button.
  useEffect(() => { document.getElementById(titleId)?.focus(); }, [load.status, titleId]);

  async function add(dayNumber: number) {
    if (!token || busyRef.current) return;
    busyRef.current = true;
    setAddingTo(dayNumber);
    setError("");
    const result = await addPlaceToDay(token, trip.id, dayNumber, place.id);
    busyRef.current = false;
    if (result.ok) return onAdded(result.data, dayNumber);
    setAddingTo(null);
    const { kind } = result.problem;
    if (kind === "session") expireSession();
    else if (kind === "not-found") onGone();
    else if (kind === "place-not-found") setError(labels.itinerary.problems.placeGone);
    else if (kind === "item-limit" || kind === "day-not-found") {
      // The plan was changed in another tab, so its days are read again.
      setError(labels.add.dayChanged);
      setAttempt((current) => current + 1);
    } else setError(labels.add.placeError);
  }

  // It may have been renamed or moved since it was listed.
  const { title, startDate, endDate, dayCount } = load.status === "ready" ? load.trip : trip;

  return (
    <div className={styles.chooser}>
      <div>
        <h2 id={titleId} tabIndex={-1} className={styles.title}>{labels.add.dayTitle(place.name)}</h2>
        <p className={styles.chosenTrip}>
          <span className={styles.tripTitle}>{title}</span>
          <span className={styles.tripDates}>{formatTripDates(startDate, endDate, dayCount, language)}</span>
          <button type="button" className={styles.otherTrip} onClick={() => { if (!busyRef.current) onOther(); }}>{labels.add.otherTrip}</button>
        </p>
      </div>
      {load.status === "loading" && <p role="status" className={styles.text}>{labels.details.loading}</p>}
      {load.status === "error" && (
        <>
          <p role="alert" className={styles.text}>{labels.details.loadError}</p>
          <div>
            <MagneticButton variant="ghost" pending={retrying} onClick={() => { setRetrying(true); setAttempt((current) => current + 1); }}>
              {labels.retry}
            </MagneticButton>
          </div>
        </>
      )}
      {load.status === "ready" && (
        <>
          <ul className={styles.trips}>
            {dayChoices(load.trip, place.id).map(({ day: { dayNumber, date }, count, state }) => {
              const copy = (
                <span className={styles.tripCopy}>
                  <span className={styles.dayTitle}>{formatTripDay(dayNumber, date, language)}</span>
                  <span className={styles.tripDates}>{count > 0 ? labels.itinerary.count(count) : labels.itinerary.freeDay}</span>
                </span>
              );
              return (
                <li key={dayNumber}>
                  {state === "full" ? (
                    <div className={styles.trip} data-full="">{copy}<span className={styles.tripState}>{labels.add.dayFull}</span></div>
                  ) : (
                    <button type="button" className={styles.trip} aria-busy={addingTo === dayNumber || undefined} onClick={() => void add(dayNumber)}>
                      {copy}
                      {addingTo === dayNumber ? <span className={styles.tripState}>{labels.add.adding}</span>
                        : state === "added" && <span className={styles.tripState}>{labels.add.inDay}</span>}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div role="alert">{error && <p className={styles.error}>{error}</p>}</div>
        </>
      )}
    </div>
  );
}
