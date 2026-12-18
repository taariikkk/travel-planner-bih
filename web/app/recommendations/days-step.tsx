"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type CSSProperties, type KeyboardEvent, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo } from "../components/tok/motion-presets";
import { text } from "../lib/i18n";
import { clampDays, dayFraction, MAX_DAYS, MIN_DAYS } from "../lib/recommendation-flow";
import styles from "./recommendations.module.css";

type Props = { value: number; onChange: (days: number) => void; onConfirm: () => void };

/**
 * Step 3: the trip length on a native range input dressed as a jade track, with one-day steps
 * on either side. The large number rolls up or down with the change.
 */
export function DaysStep({ value, onChange, onConfirm }: Props) {
  const t = text[useLanguage()].rec;
  const reduce = useReducedMotion();
  // The number rolls the way the value moved; adjusted while rendering, as React suggests for derived state.
  const [shown, setShown] = useState({ value, direction: 1 });
  if (shown.value !== value) setShown({ value, direction: value > shown.value ? 1 : -1 });
  const direction = shown.value !== value ? (value > shown.value ? 1 : -1) : shown.direction;
  const fill = { "--fill": dayFraction(value) } as CSSProperties;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    onConfirm();
  }

  return (
    <div className={styles.days}>
      <div className={styles.daysValue} aria-hidden="true">
        <span className={styles.daysNumber}>
          <AnimatePresence initial={false} mode="popLayout" custom={direction}>
            <motion.span
              key={value}
              custom={direction}
              initial={reduce ? { opacity: 0 } : { y: `${direction * 70}%`, opacity: 0 }}
              animate={{ y: "0%", opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { y: `${direction * -70}%`, opacity: 0 }}
              transition={{ duration: reduce ? 0.15 : 0.55, ease: easeOutExpo }}
            >
              {value}
            </motion.span>
          </AnimatePresence>
        </span>
        <span className={styles.daysWord}>{t.daysWord(value)}</span>
      </div>

      <div className={styles.daysControl}>
        <button type="button" className={styles.daysStepButton} aria-label={t.fewerDays} disabled={value <= MIN_DAYS} onClick={() => onChange(clampDays(value - 1))}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
        <div className={styles.daysTrack}>
          <input
            id="travel-days"
            type="range"
            min={MIN_DAYS}
            max={MAX_DAYS}
            step={1}
            value={value}
            style={fill}
            aria-label={t.days}
            aria-valuetext={t.daysLabel(value)}
            onChange={(event) => onChange(clampDays(Number(event.target.value)))}
            onKeyDown={onKeyDown}
          />
          <ol className={styles.daysMarks}>
            {t.dayMarks.map(([days, label]) => (
              <li key={days} style={{ left: `${dayFraction(days) * 100}%` }}>
                <button type="button" data-active={value === days || undefined} onClick={() => onChange(days)}>
                  {label}
                </button>
              </li>
            ))}
          </ol>
        </div>
        <button type="button" className={styles.daysStepButton} aria-label={t.moreDays} disabled={value >= MAX_DAYS} onClick={() => onChange(clampDays(value + 1))}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </div>
    </div>
  );
}
