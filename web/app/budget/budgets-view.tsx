"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { useAuth } from "../components/auth-provider";
import { BridgeGauge } from "../components/budget/bridge-gauge";
import { useShowEur } from "../components/budget/use-show-eur";
import { useLanguage } from "../components/language-provider";
import { MagneticButton, MagneticLink } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import type { TripBudgetSummary } from "../lib/api";
import { toEur } from "../lib/budget";
import { formatEur, formatPlanUse, formatTripDates, text } from "../lib/i18n";
import { groupTrips, localToday, type TripGroup } from "../lib/trips";
import { listBudgets, useSessionExpiry } from "../trips/trip-api";
import list from "../trips/trips.module.css";
import styles from "./budgets.module.css";

type Load = { status: "loading" | "error" } | { status: "ready"; groups: TripGroup<TripBudgetSummary>[] };

/** Every trip with what was spent on it, in the groups of the trips page. */
export function BudgetsView() {
  const language = useLanguage();
  const labels = text[language].budget;
  const { token } = useAuth();
  const reduce = useReducedMotion();
  const ids = useId();
  const expireSession = useSessionExpiry("/budget");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const onSessionExpired = useEffectEvent(expireSession);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    listBudgets(token, controller.signal)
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

  return (
    <main className={list.page}>
      <div className={list.inner}>
        <header className={list.intro}>
          <h1 className={list.title}>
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
          <p className={list.lead}>{labels.description}</p>
        </header>

        {load.status === "loading" && <p role="status" className={list.notice}>{labels.loading}</p>}

        {load.status === "error" && (
          <div className={list.failure}>
            <p role="alert">{labels.loadError}</p>
            <MagneticButton variant="ghost" pending={retrying} onClick={() => { setRetrying(true); setAttempt((current) => current + 1); }}>{labels.retry}</MagneticButton>
          </div>
        )}

        {load.status === "ready" && load.groups.length === 0 && (
          <section className={styles.empty} aria-labelledby={`${ids}-empty`}>
            <div className={styles.emptyGauge}><BridgeGauge plannedKm={null} totalKm={0} /></div>
            <div className={list.emptyCopy}>
              <h2 id={`${ids}-empty`}>{labels.emptyTitle[0]}<br /><em>{labels.emptyTitle[1]}</em></h2>
              <p>{labels.emptyText}</p>
              <div className={list.emptyActions}><MagneticLink href="/trips">{labels.emptyAction}</MagneticLink></div>
            </div>
          </section>
        )}

        {load.status === "ready" && load.groups.map((group) => (
          <section key={group.status} className={list.group} aria-labelledby={`${ids}-${group.status}`}>
            <h2 id={`${ids}-${group.status}`} className={list.groupTitle}>{text[language].trips.groups[group.status]}</h2>
            <ul className={styles.rows}>
              {group.trips.map((budget) => <li key={budget.tripId}><BudgetRow budget={budget} /></li>)}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}

/** One trip of the list. The title link covers the whole row. */
function BudgetRow({ budget }: { budget: TripBudgetSummary }) {
  const language = useLanguage();
  const [showEur] = useShowEur();
  const { tripId, title, startDate, endDate, dayCount, plannedKm, totalKm } = budget;
  return (
    <article className={styles.row}>
      <div className={styles.rowBody}>
        <h3 className={styles.rowTitle}>
          <Link href={`/trips/${encodeURIComponent(tripId)}/budget`} className={styles.rowLink}><span>{title}</span></Link>
        </h3>
        <p className={styles.rowDates}>{formatTripDates(startDate, endDate, dayCount, language)}</p>
      </div>
      <div className={styles.rowGauge}><BridgeGauge plannedKm={plannedKm} totalKm={totalKm} size="sm" /></div>
      <p className={styles.rowAmount} data-empty={plannedKm === null && totalKm === 0 ? "" : undefined}>
        {formatPlanUse(totalKm, plannedKm, language)}
        {showEur && totalKm > 0 && <> <span className={styles.rowEur}>{formatEur(toEur(totalKm), language)}</span></>}
      </p>
    </article>
  );
}
