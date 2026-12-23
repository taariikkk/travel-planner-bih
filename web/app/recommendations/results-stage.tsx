"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticButton, MagneticLink } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import type { Recommendation } from "../lib/api";
import { text } from "../lib/i18n";
import { RecommendationCard } from "./recommendation-card";
import { RecommendationMap } from "./recommendation-map";
import styles from "./recommendations.module.css";

export type SearchStatus = "searching" | "done" | "error";

type Props = {
  status: SearchStatus;
  results: readonly Recommendation[];
  error: string;
  activeId: string | null;
  onActive: (id: string | null) => void;
  onRetry: () => void;
};

/** The answer: the map of BiH beside the cards, best match first. */
export function ResultsStage({ status, results, error, activeId, onActive, onRetry }: Props) {
  const t = text[useLanguage()].rec;
  const reduce = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searching = status === "searching";

  // Once the answer is in, focus moves to it so it is announced and Tab continues from there.
  useEffect(() => {
    if (status !== "searching") headingRef.current?.focus({ preventScroll: true });
  }, [status]);

  function pick(id: string) {
    document.getElementById(`recommendation-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }

  return (
    <section id="results" className={styles.results} aria-labelledby="results-title" aria-busy={searching}>
      <div className={styles.resultsHead}>
        <p className={tok.eyebrow}>{t.resultsEyebrow}</p>
        <h2 ref={headingRef} id="results-title" tabIndex={-1} className={styles.resultsTitle}>
          <span className={tok.lineMask}>
            <motion.span
              className={tok.line}
              initial={reduce ? false : { y: LINE_HIDDEN }}
              animate={{ y: "0%" }}
              transition={{ duration: 1.1, delay: 0.2, ease: easeOutExpo }}
            >
              {t.resultsTitle}
            </motion.span>
          </span>
        </h2>
        <p className={styles.resultsDescription}>{t.resultsDescription}</p>
        <p role="status" className={styles.visuallyHidden}>
          {searching ? t.loading : status === "done" ? t.shown(results.length) : ""}
        </p>
      </div>

      <div className={styles.resultsLayout}>
        <div className={styles.mapColumn}>
          <RecommendationMap searching={searching} results={status === "done" ? results : []} activeId={activeId} onActive={onActive} onPick={pick} />
          <AnimatePresence>
            {searching && (
              <motion.p
                className={styles.searchingNote}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4 }}
              >
                <span className={styles.searchingDot} aria-hidden="true" />
                {t.searching}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className={styles.cardsColumn}>
          {searching && (
            <div className={styles.skeletons} aria-hidden="true">
              <span className={styles.skeletonFeatured} />
              {[0, 1, 2, 3].map((index) => <span key={index} className={styles.skeletonArch} />)}
            </div>
          )}

          {status === "error" && (
            <div className={styles.resultsError} role="alert">
              <p>{error || t.unavailable}</p>
              <MagneticButton variant="ghost" onClick={onRetry}>{t.retry}</MagneticButton>
            </div>
          )}

          {status === "done" && results.length === 0 && (
            <div className={styles.resultsEmpty}>
              <p className={styles.resultsEmptyTitle}>{t.emptyResultsTitle}</p>
              <p>{t.emptyResultsText}</p>
              <MagneticLink href="/explore" variant="ghost">{t.exploreAll}</MagneticLink>
            </div>
          )}

          {status === "done" && results.length > 0 && (
            <ol className={styles.cards}>
              {results.map((result, index) => (
                <li key={result.id} data-featured={index === 0 || undefined}>
                  <RecommendationCard result={result} rank={index + 1} featured={index === 0} active={activeId === result.id} onActive={onActive} />
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
