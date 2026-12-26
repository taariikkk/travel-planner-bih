"use client";

import { useId } from "react";
import { text } from "../../lib/i18n";
import { useLanguage } from "../language-provider";
import styles from "./trip-form.module.css";

type Props = { label: string; value: number; max: number; onChange(next: number): void };

/** A count from 1 to `max`. At a bound the button stays focusable, so keyboard users keep their place. */
export function Stepper({ label, value, max, onChange }: Props) {
  const labels = text[useLanguage()].trips.form;
  const labelId = useId();
  const step = (offset: -1 | 1, name: string, icon: string) => {
    const next = value + offset;
    const outside = next < 1 || next > max;
    return (
      <button type="button" className={styles.step} aria-label={name} aria-disabled={outside || undefined} onClick={() => { if (!outside) onChange(next); }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d={icon} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    );
  };
  return (
    <div role="group" aria-labelledby={labelId} className={styles.stepper}>
      <span id={labelId} className={styles.stepperLabel}>{label}</span>
      {step(-1, labels.fewer(label), "M6 12h12")}
      <output className={styles.stepperValue}>{value}</output>
      {step(1, labels.more(label), "M6 12h12M12 6v12")}
    </div>
  );
}
