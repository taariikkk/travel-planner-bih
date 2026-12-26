"use client";

import Link from "next/link";
import { type ReactNode, type RefObject, useEffect, useEffectEvent, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { MagneticButton } from "../../components/tok/magnetic-link";
import { TripForm } from "../../components/trips/trip-form";
import type { TripDetails, TripRequest, TripSummary } from "../../lib/api";
import { formatTripDates, text } from "../../lib/i18n";
import { draftFromDestination, localToday, TRIP_LIMITS, type TripChoice, type TripProblem, tripsAhead } from "../../lib/trips";
import { createTrip, listTrips, useSessionExpiry } from "../../trips/trip-api";
import styles from "./add-to-plan.module.css";

export type PlannedDestination = { id: string; slug: string; name: string; suggestedStayMinDays: number; suggestedStayRecommendedDays?: number | null };

type Props = {
  title: string;
  titleId: string;
  /** The page is this destination's, and a new trip starts with it. */
  destination: PlannedDestination;
  /** Set while something is being saved: the dialog stays, and no second request starts. */
  busyRef: RefObject<boolean>;
  /** Which of the traveller's trips are offered. */
  choose(trips: readonly TripSummary[], today: string): TripChoice[];
  /** True when the only trip there is needs no choosing. */
  skipOnly?: boolean;
  /** Why the traveller is back here. */
  notice?: string;
  /** Resolves to what went wrong, or to null. */
  onPick(trip: TripSummary): Promise<string | null>;
  onCreated(trip: TripDetails): void;
  onClose(): void;
};
type Load = { status: "loading" | "error" } | { status: "ready"; choices: TripChoice[] };

/** Pick one of the trips ahead, or start a new one; with no trip to pick it is the new-trip form at once. */
export function TripChooser({ title, titleId, destination, busyRef, choose, skipOnly = false, notice = "", onPick, onCreated, onClose }: Props) {
  const language = useLanguage();
  const labels = text[language].trips;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(`/destinations/${destination.slug}`);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [error, setError] = useState(notice);

  const choices = load.status === "ready" ? load.choices : [];
  const view = load.status !== "ready" ? load.status : creating || choices.length === 0 ? "form" : "list";

  const onSessionExpired = useEffectEvent(expireSession);
  const onLoaded = useEffectEvent((trips: TripSummary[]) => {
    const offered = choose(trips, localToday(new Date()));
    if (skipOnly && offered.length === 1) void onPick(offered[0].trip);
    else setLoad({ status: "ready", choices: offered });
  });

  useEffect(() => {
    // Another request on the page found the session expired and signed out; nothing here can load or save.
    if (!token) return onSessionExpired();
    const controller = new AbortController();
    listTrips(token, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        if (result.ok) onLoaded(result.data);
        else if (result.problem.kind === "session") onSessionExpired();
        else setLoad({ status: "error" });
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) throw reason;
      });
    return () => controller.abort();
  }, [attempt, token]);

  // Each view replaces the one that had the focus, so it moves to the new heading.
  useEffect(() => {
    if (view !== "loading") document.getElementById(titleId)?.focus();
  }, [titleId, view]);

  async function pick(trip: TripSummary) {
    if (busyRef.current) return;
    busyRef.current = true;
    setPickedId(trip.id);
    setError("");
    const problem = await onPick(trip);
    busyRef.current = false;
    setPickedId(null);
    if (problem) setError(problem);
  }

  async function create(request: TripRequest): Promise<TripProblem | null> {
    if (!token) return { kind: "session" };
    busyRef.current = true;
    const result = await createTrip(token, request);
    busyRef.current = false;
    if (result.ok) {
      onCreated(result.data);
      return null;
    }
    if (result.problem.kind === "session") expireSession();
    return result.problem;
  }

  if (view === "form") {
    return (
      <TripForm
        initial={draftFromDestination(destination)} titleId={titleId} submit={create}
        onCancel={choices.length > 0 ? () => setCreating(false) : onClose}
      />
    );
  }

  return (
    <div className={styles.chooser}>
      <h2 id={titleId} tabIndex={-1} className={styles.title}>{title}</h2>
      {view === "loading" && <p role="status" className={styles.text}>{labels.loading}</p>}
      {view === "error" && (
        <>
          <p role="alert" className={styles.text}>{labels.loadError}</p>
          <div>
            <MagneticButton variant="ghost" pending={retrying} onClick={() => { setRetrying(true); setAttempt((current) => current + 1); }}>
              {labels.retry}
            </MagneticButton>
          </div>
        </>
      )}
      {view === "list" && (
        <>
          <ul className={styles.trips}>
            {choices.map(({ trip, state }) => {
              const copy = (
                <span className={styles.tripCopy}>
                  <span className={styles.tripTitle}>{trip.title}</span>
                  <span className={styles.tripDates}>{formatTripDates(trip.startDate, trip.endDate, trip.dayCount, language)}</span>
                </span>
              );
              return (
                <li key={trip.id}>
                  {state === "added" ? (
                    <Link href={`/trips/${trip.id}`} className={styles.trip}>{copy}<span className={styles.tripState}>{labels.add.added}</span></Link>
                  ) : state === "full" ? (
                    <div className={styles.trip} data-full="">{copy}<span className={styles.tripState}>{labels.add.full(TRIP_LIMITS.destinations)}</span></div>
                  ) : (
                    <button type="button" className={styles.trip} aria-busy={pickedId === trip.id || undefined} onClick={() => void pick(trip)}>
                      {copy}
                      {pickedId === trip.id && <span className={styles.tripState}>{labels.add.adding}</span>}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div role="alert">{error && <p className={styles.error}>{error}</p>}</div>
          <div className={styles.actions}>
            <MagneticButton variant="ghost" onClick={() => { if (!busyRef.current) { setError(""); setCreating(true); } }}>{labels.newTrip}</MagneticButton>
          </div>
        </>
      )}
    </div>
  );
}

type StepProps = Pick<Props, "title" | "titleId" | "destination" | "busyRef" | "onClose"> & {
  /** Where the last thing from this page went: the next one most likely goes to the same trip. */
  lastTrip: TripSummary | null;
  /** What comes after the trip. Both ways lead back to the trips; `onGone` also says that this one was deleted in the meantime. */
  children(trip: TripSummary, back: { onOther(): void; onGone(): void }): ReactNode;
};

const offerAll = (trips: readonly TripSummary[], today: string) => tripsAhead(trips, today).map((trip) => ({ trip, state: "available" as const }));

/** First the trip, then what `children` asks about it. */
export function TripStep({ lastTrip, children, ...chooser }: StepProps) {
  const { gone } = text[useLanguage()].trips.add;
  const [trip, setTrip] = useState(lastTrip);
  /** Null until the traveller comes back from a trip, and then why. */
  const [returned, setReturned] = useState<string | null>(null);

  function backToTrips(reason: string) {
    setReturned(reason);
    setTrip(null);
  }

  if (trip) return children(trip, { onOther: () => backToTrips(""), onGone: () => backToTrips(gone) });
  return (
    <TripChooser
      {...chooser} choose={offerAll} skipOnly={returned === null} notice={returned ?? ""}
      onPick={async (picked) => { setTrip(picked); return null; }} onCreated={setTrip}
    />
  );
}

/** The trip that was picked, under the title of the step after it. */
export function ChosenTrip({ trip, busyRef, onOther }: { trip: Pick<TripSummary, "title" | "startDate" | "endDate" | "dayCount">; busyRef: RefObject<boolean>; onOther(): void }) {
  const language = useLanguage();
  return (
    <p className={styles.chosenTrip}>
      <span className={styles.tripTitle}>{trip.title}</span>
      <span className={styles.tripDates}>{formatTripDates(trip.startDate, trip.endDate, trip.dayCount, language)}</span>
      <button type="button" className={styles.otherTrip} onClick={() => { if (!busyRef.current) onOther(); }}>{text[language].trips.add.otherTrip}</button>
    </p>
  );
}
