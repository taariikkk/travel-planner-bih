"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import type { TripBudget } from "../../lib/api";
import { BUDGET_LIMITS, type ChangeProblem, parseKm, planOutlook, planStep } from "../../lib/budget";
import { formatAmount, formatKm, keepAmounts, text } from "../../lib/i18n";
import { ItineraryIcon } from "../../trips/[id]/itinerary-icon";
import { useLanguage } from "../language-provider";
import { MagneticButton } from "../tok/magnetic-link";
import { Tick } from "../tok/tick";
import tok from "../tok/tok.module.css";
import styles from "./budget-form.module.css";
import { FormProblem } from "./form-problem";
import { kmErrorText } from "./km-field";
import { MoneyField } from "./money-field";
import { useSending } from "./use-sending";

type Props = {
  budget: Pick<TripBudget, "plannedKm" | "totalKm" | "dayCount">;
  /** Id for a heading that names the dialog around the form. The dialog then takes care of the focus as well. */
  titleId?: string;
  /** Follows the plan while it is being written; null while it is none. */
  onDraft?(plannedKm: number | null): void;
  /** Null removes the plan. Resolves to null once saved, or to what went wrong. */
  save(plannedKm: number | null): Promise<ChangeProblem | null>;
  onCancel(): void;
};

/** One amount for the whole trip, and what it would mean. It may be less than what is spent already. */
export function PlanForm({ budget: { plannedKm, totalKm, dayCount }, titleId, onDraft, save, onCancel }: Props) {
  const language = useLanguage();
  const labels = text[language].budget.form;
  const amountRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState(() => (plannedKm === null ? "" : formatAmount(plannedKm, language)));
  const [checked, setChecked] = useState(false);
  const [removing, setRemoving] = useState(false);
  /** Counts the submits that found the focus already on the wrong field, where moving it there says nothing. */
  const [refusals, setRefusals] = useState(0);
  const { pending, problem, send, clearProblem } = useSending();
  const parsed = parseKm(amount, BUDGET_LIMITS.plannedKm);
  const outlook = parsed.ok ? planOutlook(parsed.value, totalKm, dayCount) : null;

  const inDialog = titleId !== undefined;
  useEffect(() => {
    if (inDialog) return;
    amountRef.current?.focus({ preventScroll: true });
    amountRef.current?.select();
  }, [inDialog]);

  function write(next: string) {
    setRefusals(0);
    setAmount(next);
    const plan = parseKm(next, BUDGET_LIMITS.plannedKm);
    onDraft?.(plan.ok ? plan.value : null);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setChecked(true);
    clearProblem();
    if (parsed.ok) {
      setRemoving(false);
      return void send(() => save(parsed.value));
    }
    if (document.activeElement === amountRef.current) setRefusals((count) => count + 1);
    else amountRef.current?.focus();
  }

  function meaning(): string {
    if (!outlook) return "";
    const { left, over, spent, daily } = labels.outlook;
    const amountText = formatKm(outlook.amountKm, language);
    if (outlook.kind === "left") return left(formatKm(totalKm, language), amountText);
    if (outlook.kind === "over") return over(amountText);
    return outlook.kind === "daily" ? daily(amountText) : spent;
  }

  const step = (direction: 1 | -1, name: string, icon: "plus" | "minus") => (
    <button type="button" className={styles.round} aria-label={name} onClick={() => { if (!pending) write(formatAmount(planStep(parsed.ok ? parsed.value : null, direction), language)); }}>
      <ItineraryIcon name={icon} />
    </button>
  );
  const messages: Partial<Record<ChangeProblem["kind"], string>> = { invalid: labels.errors.invalid, "not-found": labels.errors.tripGone };

  return (
    <form className={styles.form} noValidate onSubmit={onSubmit} aria-labelledby={titleId} aria-label={inDialog ? undefined : labels.planTitle}>
      {inDialog ? <h2 id={titleId} className={styles.title}>{labels.planTitle}</h2> : <p className={styles.question}>{labels.planTitle}</p>}
      <div className={styles.step}>
        <MoneyField label={labels.plan} value={amount} max={BUDGET_LIMITS.plannedKm} checked={checked} readOnly={pending} inputRef={amountRef} onChange={write} />
        {step(-1, labels.less, "minus")}
        {step(1, labels.more, "plus")}
      </div>
      <p className={styles.outlook} aria-live="polite">{keepAmounts(meaning())}</p>
      <FormProblem text={problem && (messages[problem] ?? labels.errors.planNotSaved)} />
      <div className={styles.end}>
        {/* Always rendered, unlike the alert above, so a repeated error is still heard. */}
        <div role="alert" className={tok.visuallyHidden}>{refusals > 0 && !parsed.ok && <p key={refusals}>{kmErrorText(parsed.error, BUDGET_LIMITS.plannedKm, language)}</p>}</div>
        <MagneticButton type="submit" maxPull={8} icon={<Tick />} pending={pending && !removing}>{pending && !removing ? labels.saving : labels.savePlan}</MagneticButton>
        <button type="button" className={styles.quiet} disabled={pending} onClick={onCancel}>{labels.cancel}</button>
        {plannedKm !== null && (
          <button
            type="button" className={`${styles.quiet} ${styles.apart}`} aria-disabled={pending || undefined}
            onClick={() => { if (pending) return; setRemoving(true); void send(() => save(null)); }}
          >
            {pending && removing ? labels.removing : labels.removePlan}
          </button>
        )}
      </div>
    </form>
  );
}
