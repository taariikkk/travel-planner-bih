"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { MagneticButton, MagneticLink } from "../../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { TripArch } from "../../components/trips/trip-arch";
import { TripDialog } from "../../components/trips/trip-dialog";
import { TripForm } from "../../components/trips/trip-form";
import type { TripDetails, TripRequest } from "../../lib/api";
import { formatTripDates, formatTripDay, text } from "../../lib/i18n";
import { type RemovedDays, saveTripEdit, type TripFormProblem } from "../../lib/trips";
import { getTrip, updateTrip, useSessionExpiry } from "../trip-api";
import { DeleteTripDialog } from "./delete-trip-dialog";
import styles from "./trip.module.css";

type Load = { status: "loading" | "error" | "not-found" } | { status: "ready"; trip: TripDetails };

/** One trip: its dates, travellers and destinations, its days, and the dialogs that edit and delete it. */
export function TripView({ id }: { id: string }) {
  const language = useLanguage();
  const labels = text[language].trips;
  const { token } = useAuth();
  const router = useRouter();
  const reduce = useReducedMotion();
  const ids = useId();
  const expireSession = useSessionExpiry(`/trips/${id}`);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [saved, setSaved] = useState(false);
  /** The dialog stays while changes are being saved, so their outcome is never lost. */
  const saving = useRef(false);

  const onSessionExpired = useEffectEvent(expireSession);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getTrip(token, id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        if (result.ok) setLoad({ status: "ready", trip: result.data });
        else if (result.problem.kind === "session") onSessionExpired();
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

  async function save(request: TripRequest, confirmed: RemovedDays | null): Promise<TripFormProblem | null> {
    if (!token) return { kind: "session" };
    saving.current = true;
    const problem = await saveTripEdit(request, confirmed, {
      async save(checked) {
        const result = await updateTrip(token, id, checked);
        if (!result.ok) return result.problem;
        setLoad({ status: "ready", trip: result.data });
        return null;
      },
      reload: () => getTrip(token, id),
    });
    saving.current = false;
    if (!problem) {
      setDialog(null);
      setSaved(true);
    } else if (problem.kind === "session") expireSession();
    return problem;
  }

  function closeForm() {
    if (!saving.current) setDialog(null);
  }

  if (load.status === "loading") return <main className={styles.state}><p role="status">{labels.details.loading}</p></main>;
  if (load.status !== "ready") {
    const missing = load.status === "not-found";
    return (
      <main className={styles.state}>
        <div className={styles.stateCopy}>
          {/* The alert wraps the heading: a role on the heading itself would replace it. */}
          <div role="alert"><h1>{missing ? labels.details.notFound : labels.details.loadError}</h1></div>
          {missing
            ? <MagneticLink href="/trips">{labels.details.back}</MagneticLink>
            : <MagneticButton variant="ghost" pending={retrying} onClick={retry}>{labels.retry}</MagneticButton>}
        </div>
      </main>
    );
  }

  const { trip } = load;
  const reveal = (delay: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.9, delay, ease: easeOutExpo },
  });

  return (
    <main className={styles.page}>
      <div className={styles.inner}>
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
          <TripArch destination={trip.destinations[0]} sizes="(min-width: 960px) 44vw, 92vw" />
        </header>

        <section className={styles.days} aria-labelledby={`${ids}-days`}>
          <h2 id={`${ids}-days`} className={styles.daysTitle}>{labels.details.days}</h2>
          <ol className={styles.dayList}>
            {trip.days.map((day) => (
              <li key={day.id} className={styles.day} data-planned={day.items.length > 0 ? "" : undefined}>
                <h3 className={styles.dayTitle}>{formatTripDay(day.dayNumber, day.date, language)}</h3>
                {day.items.length > 0 ? (
                  <ol className={styles.items}>
                    {[...day.items].sort((left, right) => left.order - right.order).map((item) => <li key={item.id}>{item.place.name}</li>)}
                  </ol>
                ) : <p className={styles.emptyDay}>{labels.details.emptyDay}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <TripDialog open={dialog === "edit"} onClose={closeForm} labelledBy={`${ids}-form`}>
        <TripForm trip={trip} titleId={`${ids}-form`} submit={save} onCancel={closeForm} />
      </TripDialog>
      <DeleteTripDialog trip={trip} open={dialog === "delete"} onClose={() => setDialog(null)} onDeleted={() => router.push("/trips")} />
    </main>
  );
}
