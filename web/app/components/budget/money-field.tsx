"use client";

import { type RefObject, useId } from "react";
import { couldBeMisread, parseKm } from "../../lib/budget";
import { formatKm, text } from "../../lib/i18n";
import { useLanguage } from "../language-provider";
import styles from "./budget-form.module.css";
import { kmErrorText } from "./km-field";

type Props = {
  label: string;
  value: string;
  max: number;
  /** Set once the form was submitted; until then an unfinished amount is not an error. */
  checked: boolean;
  /** It is being saved, so it does not change any more. */
  readOnly: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange(value: string): void;
};

/** How wide the figures stand in Fraunces, in em; whatever is between them is narrower. */
const DIGIT = 0.56;
const BETWEEN = 0.27;
const amountWidth = (written: string) => Math.max(DIGIT, [...written].reduce((width, letter) => width + (/\d/.test(letter) ? DIGIT : BETWEEN), 0)) + 0.06;

/** An amount in KM, as wide as what is written in it. When it could mean something else, the line below says how it was read. */
export function MoneyField({ label, value, max, checked, readOnly, inputRef, onChange }: Props) {
  const language = useLanguage();
  const id = useId();
  const parsed = parseKm(value, max);
  const error = checked && !parsed.ok ? kmErrorText(parsed.error, max, language) : null;
  const { budget, destinationPage } = text[language];

  return (
    <div className={styles.amount}>
      <label className={styles.money}>
        <input
          ref={inputRef} type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" maxLength={16} placeholder="0" aria-label={label} readOnly={readOnly}
          aria-invalid={error ? true : undefined} aria-describedby={`${id}-reading`} style={{ width: `${amountWidth(value)}em` }}
          value={value} onChange={(event) => onChange(event.target.value)}
        />
        <span aria-hidden="true">{destinationPage.story.currency}</span>
      </label>
      <p id={`${id}-reading`} className={styles.reading} data-wrong={error ? "" : undefined}>
        {error ?? (parsed.ok && couldBeMisread(value) ? budget.form.readAs(formatKm(parsed.value, language, "always")) : "")}
      </p>
    </div>
  );
}
