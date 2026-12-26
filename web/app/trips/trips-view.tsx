"use client";

import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useAuth } from "../components/auth-provider";
import { useLanguage } from "../components/language-provider";
import { MagneticButton, MagneticLink } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { TripDialog } from "../components/trips/trip-dialog";
import { TripForm } from "../components/trips/trip-form";
import type { TripRequest, TripSummary } from "../lib/api";
import { BIH_OUTLINE_PATH, BIH_SIZE } from "../lib/bih-geo";
import { text } from "../lib/i18n";
import { groupTrips, localToday, type TripGroup, type TripProblem } from "../lib/trips";
import { createTrip, listTrips, useSessionExpiry } from "./trip-api";
import { TripRow } from "./trip-row";
import styles from "./trips.module.css";

type Load = { status: "loading" | "error" } | { status: "ready"; groups: TripGroup<TripSummary>[] };

/** The traveller's trips by status, nearest first, and the dialog that starts a new one. */
export function TripsView() {
  const labels = text[useLanguage()].trips;
  const { token } = useAuth();
  const router = useRouter();
  const reduce = useReducedMotion();
  const ids = useId();
  const expireSession = useSessionExpiry("/trips");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [creating, setCreating] = useState(false);
  /** The dialog stays while a trip is being saved, so its outcome is never lost. */
  const saving = useRef(false);

  const onSessionExpired = useEffectEvent(expireSession);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    listTrips(token, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        if (result.ok) setLoad({ status: "ready", groups: groupTrips(result.data, localToday(new Date())) });
        else if (result.problem.kind === "session") onSessionExpired();
        else setLoad({ status: "error" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) throw error;
      });
    return () => controller.abort();
  }, [attempt, token]);

  function retry() {
    setRetrying(true);
    setAttempt((current) => current + 1);
  }

  async function create(request: TripRequest): Promise<TripProblem | null> {
    if (!token) return { kind: "session" };
    saving.current = true;
    const result = await createTrip(token, request);
    if (result.ok) {
      router.push(`/trips/${result.data.id}`);
      return null;
    }
    saving.current = false;
    if (result.problem.kind === "session") expireSession();
    return result.problem;
  }

  function closeForm() {
    if (!saving.current) setCreating(false);
  }

  const reveal = (delay: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.9, delay, ease: easeOutExpo },
  });
  const empty = load.status === "ready" && load.groups.length === 0;
  const newTrip = <MagneticButton aria-haspopup="dialog" onClick={() => setCreating(true)}>{labels.newTrip}</MagneticButton>;

  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <header className={styles.intro}>
          <h1 className={styles.title}>
            {labels.title.map((line, index) => (
              <span key={line} className={tok.lineMask}>
                <motion.span
                  className={tok.line}
                  initial={reduce ? false : { y: LINE_HIDDEN }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 1.1, delay: 0.1 + index * 0.12, ease: easeOutExpo }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.div className={styles.introAside} {...reveal(0.45)}>
            <p className={styles.lead}>{labels.description}</p>
            {/* With no trips yet, the empty state below carries this button. */}
            {!empty && newTrip}
          </motion.div>
        </header>

        {load.status === "loading" && <p role="status" className={styles.notice}>{labels.loading}</p>}

        {load.status === "error" && (
          <div className={styles.failure}>
            <p role="alert">{labels.loadError}</p>
            <MagneticButton variant="ghost" pending={retrying} onClick={retry}>{labels.retry}</MagneticButton>
          </div>
        )}

        {empty && (
          <section className={styles.empty} aria-labelledby={`${ids}-empty`}>
            <svg className={styles.emptyOutline} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
              <path d={BIH_OUTLINE_PATH} />
            </svg>
            <div className={styles.emptyCopy}>
              <h2 id={`${ids}-empty`}>{labels.emptyTitle[0]}<br /><em>{labels.emptyTitle[1]}</em></h2>
              <p>{labels.emptyText}</p>
              <div className={styles.emptyActions}>
                {newTrip}
                <MagneticLink href="/explore" variant="ghost">{labels.explore}</MagneticLink>
              </div>
            </div>
          </section>
        )}

        {load.status === "ready" && load.groups.map((group) => (
          <section key={group.status} className={styles.group} aria-labelledby={`${ids}-${group.status}`}>
            <h2 id={`${ids}-${group.status}`} className={styles.groupTitle}>{labels.groups[group.status]}</h2>
            <ul className={styles.rows}>
              {group.trips.map((trip) => <li key={trip.id}><TripRow trip={trip} /></li>)}
            </ul>
          </section>
        ))}
      </div>

      <TripDialog open={creating} onClose={closeForm} labelledBy={`${ids}-form`}>
        <TripForm titleId={`${ids}-form`} submit={create} onCancel={closeForm} />
      </TripDialog>
    </main>
  );
}
