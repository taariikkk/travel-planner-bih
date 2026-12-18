"use client";

import { motion, useReducedMotion } from "motion/react";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo } from "../components/tok/motion-presets";
import { text } from "../lib/i18n";
import { PREFERENCE_STEPS, type Preferences, summarizePreferences } from "../lib/recommendation-flow";
import styles from "./recommendations.module.css";

type Props = { preferences: Preferences; onEdit: (step: number) => void };

/**
 * The preferences folded into a slim bar that rides below the header while the results are read.
 * Each chip reopens its own step.
 */
export function PreferenceSummary({ preferences, onEdit }: Props) {
  const t = text[useLanguage()].rec;
  const reduce = useReducedMotion();
  const chips = summarizePreferences(preferences, t);

  return (
    <motion.div
      layoutId="preferences-shell"
      className={styles.summary}
      style={{ borderRadius: 32 }}
      transition={reduce ? { duration: 0 } : { duration: 0.7, ease: easeOutExpo }}
    >
      <motion.div
        className={styles.summaryInner}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45, delay: reduce ? 0 : 0.35 }}
      >
        <span className={styles.summaryLabel}>{t.summaryLabel}</span>
        <ul className={styles.summaryChips}>
          {chips.map((chip, index) => {
            const stepIndex = PREFERENCE_STEPS.indexOf(chip.step);
            return (
              <li key={chip.step}>
                <button type="button" className={styles.summaryChip} aria-label={`${t.editStep(t.stepNames[stepIndex])}: ${chip.label}`} onClick={() => onEdit(stepIndex)}>
                  <span className={styles.summaryIndex} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  {chip.label}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className={styles.summaryEdit} onClick={() => onEdit(0)}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t.edit}
        </button>
      </motion.div>
    </motion.div>
  );
}
