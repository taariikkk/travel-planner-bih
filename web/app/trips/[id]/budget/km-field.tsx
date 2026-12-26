"use client";

import { type RefObject, useId } from "react";
import { useLanguage } from "../../../components/language-provider";
import form from "../../../components/trips/trip-form.module.css";
import { type KmError, parseKm, toEur } from "../../../lib/budget";
import { formatEur, formatKm, type Language, text } from "../../../lib/i18n";

type Props = {
  label: string;
  value: string;
  max: number;
  /** Set once the form was submitted; until then an unfinished amount is not an error. */
  checked: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange(value: string): void;
};

/** Why an amount cannot be saved, in words. */
export function kmErrorText(error: KmError, max: number, language: Language): string {
  const { errors } = text[language].budget.form;
  return error === "range" ? errors.range(formatKm(0.01, language), formatKm(max, language)) : errors[error];
}

/** An amount in KM, written the way people write it. The line below always says how it was read, before it is saved. */
export function KmField({ label, value, max, checked, inputRef, onChange }: Props) {
  const language = useLanguage();
  const id = useId();
  const parsed = parseKm(value, max);
  const error = checked && !parsed.ok ? kmErrorText(parsed.error, max, language) : null;

  return (
    <div className={form.field}>
      <label htmlFor={id}>{label}</label>
      <div className={form.control} data-invalid={error ? "" : undefined}>
        <input
          ref={inputRef} id={id} type="text" inputMode="decimal" autoComplete="off" value={value}
          aria-invalid={error ? true : undefined} aria-describedby={`${id}-reading`}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      <p id={`${id}-reading`} className={error ? form.fieldError : form.hint}>
        {error ?? (parsed.ok ? `= ${formatKm(parsed.value, language, "always")} · ${formatEur(toEur(parsed.value), language)}` : text[language].budget.form.amountHint)}
      </p>
    </div>
  );
}
