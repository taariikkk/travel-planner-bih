"use client";

import { type FormEvent, useRef, useState } from "react";
import { useLanguage } from "../../../components/language-provider";
import { MagneticButton } from "../../../components/tok/magnetic-link";
import tok from "../../../components/tok/tok.module.css";
import form from "../../../components/trips/trip-form.module.css";
import { BUDGET_LIMITS, parseKm } from "../../../lib/budget";
import { formatAmount, text } from "../../../lib/i18n";
import { FormProblem } from "./form-problem";
import { KmField, kmErrorText } from "./km-field";
import { type ChangeProblem, useSending } from "./use-sending";

type Props = {
  plannedKm: number | null;
  /** Id for the form's heading, which names the dialog around it. */
  titleId: string;
  /** Null removes the plan. Resolves to null once saved, or to what went wrong. */
  save(plannedKm: number | null): Promise<ChangeProblem | null>;
  onCancel(): void;
};

/** One amount for the whole trip. It may be less than what is spent already: then the plan is simply broken. */
export function PlanForm({ plannedKm, titleId, save, onCancel }: Props) {
  const language = useLanguage();
  const labels = text[language].budget.form;
  const amountRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState(() => (plannedKm === null ? "" : formatAmount(plannedKm, language)));
  const [checked, setChecked] = useState(false);
  /** Counts the submits that found the focus already on the wrong field, where moving it there says nothing. */
  const [refusals, setRefusals] = useState(0);
  const { pending, problem, send, clearProblem } = useSending();
  const parsed = parseKm(amount, BUDGET_LIMITS.plannedKm);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setChecked(true);
    clearProblem();
    if (parsed.ok) return void send(() => save(parsed.value));
    if (document.activeElement === amountRef.current) setRefusals((count) => count + 1);
    else amountRef.current?.focus();
  }

  const messages: Partial<Record<ChangeProblem["kind"], string>> = { invalid: labels.errors.invalid, "not-found": labels.errors.tripGone };

  return (
    <form className={form.form} noValidate onSubmit={onSubmit} aria-labelledby={titleId}>
      <h2 id={titleId} className={form.title}>{labels.planTitle}</h2>
      <p className={form.warning}>{labels.planText}</p>
      <KmField
        label={labels.amount} value={amount} max={BUDGET_LIMITS.plannedKm} checked={checked} inputRef={amountRef}
        onChange={(next) => { setRefusals(0); setAmount(next); }}
      />
      <FormProblem text={problem && (messages[problem] ?? labels.errors.planNotSaved)} />
      <div className={form.actions}>
        {/* Always rendered, unlike the alert above, so a repeated error is still heard. */}
        <div role="alert" className={tok.visuallyHidden}>{refusals > 0 && !parsed.ok && <p key={refusals}>{kmErrorText(parsed.error, BUDGET_LIMITS.plannedKm, language)}</p>}</div>
        <MagneticButton type="submit" pending={pending}>{pending ? labels.saving : labels.savePlan}</MagneticButton>
        <button type="button" className={form.quiet} disabled={pending} onClick={onCancel}>{labels.cancel}</button>
        {plannedKm !== null && <button type="button" className={form.quiet} disabled={pending} onClick={() => void send(() => save(null))}>{labels.removePlan}</button>}
      </div>
    </form>
  );
}
