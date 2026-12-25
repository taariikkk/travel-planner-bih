"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { MagneticButton, MagneticLink } from "../../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { TripArch } from "../../components/trips/trip-arch";
import { TripDialog } from "../../components/trips/trip-dialog";
import { TripForm } from "../../components/trips/trip-form";
import type { TripRequest } from "../../lib/api";
import { createDayRoutes, type DayRoutes } from "../../lib/day-routes";
import { legKey } from "../../lib/day-schedule";
import { formatTripDates, text } from "../../lib/i18n";
import { createItinerarySync, type ItineraryChange, type ItinerarySync } from "../../lib/itinerary-sync";
import { type RemovedDays, saveTripEdit, type TripFormProblem } from "../../lib/trips";
import { changeItinerary, getDayRoute, getTrip, updateTrip, useSessionExpiry } from "../trip-api";
import { DeleteTripDialog } from "./delete-trip-dialog";
import { Itinerary } from "./itinerary";
import styles from "./trip.module.css";

type Load = { status: "loading" | "error" | "not-found" } | { status: "ready"; sync: ItinerarySync; routes: DayRoutes };

/**
 * One trip: its dates, travellers and destinations, the plan of its days, and the dialogs that edit and delete it.
 * `mapToken` is Mapbox's public token; without one the trip works, but shows no map.
 */
export function TripView({ id, mapToken }: { id: string; mapToken: string | null }) {
  const labels = text[useLanguage()].trips;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(`/trips/${id}`);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const onSessionExpired = useEffectEvent(expireSession);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getTrip(token, id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        if (result.ok) {
          const api = { send: (change: ItineraryChange) => changeItinerary(token, id, change), reload: () => getTrip(token, id) };
          const routes = createDayRoutes(async (dayNumber, signal) => {
            const answer = await getDayRoute(token, id, dayNumber, signal);
            if (!answer.ok && answer.problem.kind === "session") onSessionExpired();
            return answer;
          }, legKey);
          setLoad({ status: "ready", sync: createItinerarySync(result.data, api), routes });
        } else if (result.problem.kind === "session") onSessionExpired();
        else setLoad({ status: result.problem.kind === "not-found" ? "not-found" : "error" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) throw error;
      });
    return () => controller.abort();
  }, [attempt, id, token]);

  function retry() {
    setRetrying(true);
    setAttempt((current) => current + 1);
  }

  if (load.status === "ready" && token) return <TripScreen id={id} token={token} mapToken={mapToken} sync={load.sync} routes={load.routes} onSessionExpired={expireSession} />;
  if (load.status === "not-found") return <MissingTrip />;
  if (load.status === "error") {
    return (
      <TripState title={labels.details.loadError}>
        <MagneticButton variant="ghost" pending={retrying} onClick={retry}>{labels.retry}</MagneticButton>
      </TripState>
    );
  }
  return <main className={styles.state}><p role="status">{labels.details.loading}</p></main>;
}

function TripState({ title, children }: { title: string; children: ReactNode }) {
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

function MissingTrip() {
  const labels = text[useLanguage()].trips.details;
  return <TripState title={labels.notFound}><MagneticLink href="/trips">{labels.back}</MagneticLink></TripState>;
}

type ScreenProps = { id: string; token: string; mapToken: string | null; sync: ItinerarySync; routes: DayRoutes; onSessionExpired(): void };

function TripScreen({ id, token, mapToken, sync, routes, onSessionExpired }: ScreenProps) {
  const language = useLanguage();
  const labels = text[language].trips;
  const router = useRouter();
  const reduce = useReducedMotion();
  const ids = useId();
  const snapshot = useSyncExternalStore(sync.subscribe, sync.getSnapshot, sync.getSnapshot);
  const { trip } = snapshot;
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [saved, setSaved] = useState(false);
  /** The dialog stays while changes are being saved, so their outcome is never lost. */
  const saving = useRef(false);

  const problem = snapshot.problem?.kind;
  const expire = useEffectEvent(onSessionExpired);
  useEffect(() => {
    if (problem === "session") expire();
  }, [problem]);

  async function save(request: TripRequest, confirmed: RemovedDays | null): Promise<TripFormProblem | null> {
    saving.current = true;
    // The form reads and replaces the whole trip, so changes to its days that are still on their way go first.
    await sync.settled();
    const failure = await saveTripEdit(request, confirmed, {
      async save(checked) {
        const result = await updateTrip(token, id, checked);
        if (!result.ok) return result.problem;
        sync.replace(result.data);
        return null;
      },
      reload: () => getTrip(token, id),
    });
    saving.current = false;
    if (!failure) {
      setDialog(null);
      setSaved(true);
    } else if (failure.kind === "session") onSessionExpired();
    return failure;
  }

  function closeForm() {
    if (!saving.current) setDialog(null);
  }

  // Deleted in another tab, which only showed when a change to its days was sent.
  if (problem === "not-found") return <MissingTrip />;

  const reveal = (delay: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.9, delay, ease: easeOutExpo },
  });

  const intro = (
    <>
      <Link href="/trips" className={styles.back}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20 12H5m6 6-6-6 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {labels.details.back}
      </Link>

      <header className={styles.intro}>
        <div className={styles.introCopy}>
          <h1 className={styles.title}>
            <span className={tok.lineMask}>
              <motion.span
                className={tok.line}
                initial={reduce ? false : { y: LINE_HIDDEN }}
                animate={{ y: "0%" }}
                transition={{ duration: 1.1, delay: 0.1, ease: easeOutExpo }}
              >
                {trip.title}
              </motion.span>
            </span>
          </h1>
          <motion.div className={styles.facts} {...reveal(0.35)}>
            <p className={styles.dates}>{formatTripDates(trip.startDate, trip.endDate, trip.dayCount, language)}</p>
            <p className={styles.travelers}>{labels.travelers(trip.travelers)}</p>
            {trip.destinations.length > 0 ? (
              <ol className={styles.destinations} aria-label={labels.form.destinations}>
                {trip.destinations.map((destination) => (
                  <li key={destination.id}>
                    <Link href={`/destinations/${encodeURIComponent(destination.slug)}`} className={styles.destination}>{destination.name}</Link>
                  </li>
                ))}
              </ol>
            ) : <p className={styles.travelers}>{labels.noDestinations}</p>}
            <div className={styles.actions}>
              <MagneticButton variant="ghost" aria-haspopup="dialog" onClick={() => { setSaved(false); setDialog("edit"); }}>{labels.details.edit}</MagneticButton>
              <MagneticButton variant="ghost" size="sm" aria-haspopup="dialog" onClick={() => { setSaved(false); setDialog("delete"); }}>{labels.details.delete}</MagneticButton>
              <p className={styles.saved} aria-live="polite">{saved ? labels.details.saved : ""}</p>
            </div>
          </motion.div>
        </div>
        <TripArch destination={trip.destinations[0]} sizes="(min-width: 960px) 200px, (min-width: 600px) 260px, 116px" className={styles.introArch} />
      </header>
    </>
  );

  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <Itinerary intro={intro} mapToken={mapToken} sync={sync} snapshot={snapshot} routes={routes} />
      </div>

      <TripDialog open={dialog === "edit"} onClose={closeForm} labelledBy={`${ids}-form`}>
        <TripForm trip={trip} titleId={`${ids}-form`} submit={save} onCancel={closeForm} />
      </TripDialog>
      <DeleteTripDialog trip={trip} open={dialog === "delete"} onClose={() => setDialog(null)} onDeleted={() => router.push("/trips")} />
    </main>
  );
}
