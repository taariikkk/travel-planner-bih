"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { easeOutExpo, springSnappy } from "../components/tok/motion-presets";
import styles from "./recommendations.module.css";

export type Choice = { value: string; label: string; detail: string; icon: ReactNode };

type Props = {
  /** Distinguishes the sliding jade field of one group from another's. */
  name: string;
  label: string;
  choices: readonly Choice[];
  value: string;
  onChange: (value: string) => void;
};

/**
 * One choice from a few large cards. A jade field slides to the chosen card, the way the
 * active dot moves between links in the header.
 */
export function ChoiceCards({ name, label, choices, value, onChange }: Props) {
  const reduce = useReducedMotion();
  return (
    <div className={styles.choices} role="group" aria-label={label} data-count={choices.length}>
      {choices.map((choice, index) => {
        const chosen = choice.value === value;
        return (
          <motion.button
            key={choice.value}
            type="button"
            className={styles.choice}
            aria-pressed={chosen}
            onClick={() => onChange(choice.value)}
            initial={reduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.08 + index * 0.06, ease: easeOutExpo }}
          >
            {chosen && (
              <motion.span layoutId={`${name}-field`} className={styles.choiceField} transition={reduce ? { duration: 0 } : springSnappy} aria-hidden="true" />
            )}
            <span className={styles.choiceIcon} aria-hidden="true">{choice.icon}</span>
            <span className={styles.choiceLabel}>{choice.label}</span>
            <span className={styles.choiceDetail}>{choice.detail}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

const iconProps = { width: 30, height: 30, viewBox: "0 0 32 32", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Spending level as one, two or three stacked stones. */
export function BudgetIcon({ level }: { level: 1 | 2 | 3 }) {
  return (
    <svg {...iconProps}>
      <ellipse cx="16" cy="24" rx="9" ry="3.2" />
      {level >= 2 && <ellipse cx="16" cy="17.5" rx="7" ry="2.8" />}
      {level >= 3 && <ellipse cx="16" cy="11.5" rx="5" ry="2.4" />}
    </svg>
  );
}

export function SeasonIcon({ season }: { season: string }) {
  switch (season) {
    case "spring":
      return <svg {...iconProps}><path d="M16 27V14" /><path d="M16 18c0-4 3-7 8-7 0 4-3 7-8 7Z" /><path d="M16 21c0-3.5-2.6-6-7-6 0 3.5 2.6 6 7 6Z" /></svg>;
    case "summer":
      return <svg {...iconProps}><circle cx="16" cy="16" r="5.5" /><path d="M16 4v3m0 18v3M4 16h3m18 0h3M7.5 7.5l2.1 2.1m12.8 12.8 2.1 2.1m0-17-2.1 2.1M9.6 22.4l-2.1 2.1" /></svg>;
    case "autumn":
      return <svg {...iconProps}><path d="M8 24c0-9 6-15 17-17-1 11-7 17-17 17Z" /><path d="M8 24 18 14" /><path d="M8 24l-2 3" /></svg>;
    default:
      return <svg {...iconProps}><path d="M16 4v24M5.6 10l20.8 12M5.6 22l20.8-12" /><path d="m13 6 3 3 3-3m-6 20 3-3 3 3M6.5 14.5l4.1-.5-1.6-3.8m14.5 14.6-1.6-3.8 4.1-.5M6.5 17.5l4.1.5-1.6 3.8m14.5-14.6-1.6 3.8 4.1.5" /></svg>;
  }
}
