"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Expense, ExpenseCategory, ExpenseRequest } from "../../lib/api";
import { BUDGET_LIMITS, type ChangeProblem, EXPENSE_CATEGORIES, parseKm } from "../../lib/budget";
import { formatAmount, formatExpenseDay, text } from "../../lib/i18n";
import { addDays } from "../../lib/trips";
import { useLanguage } from "../language-provider";
import { MagneticButton } from "../tok/magnetic-link";
import { Tick } from "../tok/tick";
import tok from "../tok/tok.module.css";
import styles from "./budget-form.module.css";
import { categoryStyle } from "./category-style";
import { FormProblem } from "./form-problem";
import { kmErrorText } from "./km-field";
import { MoneyField } from "./money-field";
import { useSending } from "./use-sending";

/** The days that an expense can have. `today` is the number of the current one while the trip is under way. */
export type ExpenseDays = { startDate: string | null; dayCount: number; today: number | null };

type Props = {
  trip: ExpenseDays;
  /** The expense being changed; without it the form adds a new one. */
  expense?: Expense;
  category: ExpenseCategory;
  /** Draws a button for every category. Without it the band that holds the form says which one it is. */
  onChooseCategory?(category: ExpenseCategory): void;
  /** Id for a heading that names the dialog around the form. The dialog then takes care of the focus as well. */
  titleId?: string;
  /** Follows the amount while it is being written; null while it is none. */
  onDraft?(amountKm: number | null): void;
  /** Resolves to null once the budget is up to date, or to what went wrong. A `session` problem is the caller's to handle. */
  save(request: ExpenseRequest): Promise<ChangeProblem | null>;
  remove(expense: Expense): Promise<ChangeProblem | null>;
  onCancel(): void;
};

/** An amount is enough. The day starts as today, and the description may stay empty. Deleting does not ask, since it can be undone. */
export function ExpenseForm({ trip, expense, category, onChooseCategory, titleId, onDraft, save, remove, onCancel }: Props) {
  const language = useLanguage();
  const { budget } = text[language];
  const labels = budget.form;
  const amountRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState(() => (expense ? formatAmount(expense.amountKm, language) : ""));
  /** Undefined until somebody chooses: until then the day is today, also after midnight. */
  const [chosenDay, setChosenDay] = useState(expense?.dayNumber);
  const [description, setDescription] = useState(expense?.description ?? "");
  const [checked, setChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** Counts the submits that found the focus already on the wrong field, where moving it there says nothing. */
  const [refusals, setRefusals] = useState(0);
  const { pending, problem, send, clearProblem } = useSending();
  const parsed = parseKm(amount, BUDGET_LIMITS.amountKm);
  const wantedDay = chosenDay === undefined ? trip.today : chosenDay;
  // The trip may have got shorter since the day was chosen.
  const dayNumber = wantedDay !== null && wantedDay > trip.dayCount ? null : wantedDay;

  const inDialog = titleId !== undefined;
  useEffect(() => {
    if (!inDialog) amountRef.current?.focus({ preventScroll: true });
  }, [inDialog]);

  function write(next: string) {
    setRefusals(0);
    setAmount(next);
    const amountKm = parseKm(next, BUDGET_LIMITS.amountKm);
    onDraft?.(amountKm.ok ? amountKm.value : null);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setChecked(true);
    clearProblem();
    if (!parsed.ok) {
      if (document.activeElement === amountRef.current) setRefusals((count) => count + 1);
      else amountRef.current?.focus();
      return;
    }
    setDeleting(false);
    void send(async () => {
      const failure = await save({ category, amountKm: parsed.value, description: description.trim() || null, dayNumber });
      if (failure?.kind === "day-not-found") setChosenDay(null);
      return failure;
    });
  }

  const messages: Partial<Record<ChangeProblem["kind"], string>> = {
    invalid: labels.errors.invalid,
    "day-not-found": labels.errors.dayGone,
    "expense-limit": labels.errors.expenseLimit,
    "expense-not-found": budget.said.expenseGone,
    "not-found": labels.errors.tripGone,
    unsure: labels.errors.unsure,
  };
  const title = expense ? labels.editTitle : labels.addTitle;
  const nameOf = (day: number) => (day === trip.today ? budget.today : formatExpenseDay(day, trip.startDate && addDays(trip.startDate, day - 1), language));
  const [submit, submitting] = expense ? [labels.save, labels.saving] : [labels.add, labels.adding];

  return (
    <form className={styles.form} style={categoryStyle(category)} noValidate onSubmit={onSubmit} aria-labelledby={titleId} aria-label={inDialog ? undefined : title}>
      {inDialog && <h2 id={titleId} className={styles.title}>{title}</h2>}
      <div className={styles.fields}>
        <MoneyField label={labels.amount} value={amount} max={BUDGET_LIMITS.amountKm} checked={checked} readOnly={pending} inputRef={amountRef} onChange={write} />
        {onChooseCategory && (
          <fieldset className={styles.categories} disabled={pending}>
            <legend className={tok.visuallyHidden}>{labels.category}</legend>
            {EXPENSE_CATEGORIES.map((one) => (
              <label key={one} className={styles.category} style={categoryStyle(one)}>
                <input type="radio" name={`${titleId}-category`} value={one} checked={category === one} onChange={() => onChooseCategory(one)} />
                {budget.categories[one]}
              </label>
            ))}
          </fieldset>
        )}
        <div className={styles.extras}>
          <select
            className={`${styles.field} ${styles.day}`} aria-label={labels.day} disabled={pending} value={dayNumber ?? ""}
            onChange={(event) => { clearProblem(); setChosenDay(event.target.value === "" ? null : Number(event.target.value)); }}
          >
            <option value="">{budget.noDay}</option>
            {Array.from({ length: trip.dayCount }, (_, index) => <option key={index} value={index + 1}>{nameOf(index + 1)}</option>)}
          </select>
          <input
            className={`${styles.field} ${styles.what}`} type="text" autoComplete="off" enterKeyHint="done" maxLength={BUDGET_LIMITS.descriptionLength} readOnly={pending}
            aria-label={labels.description} placeholder={labels.descriptionPlaceholder} value={description} onChange={(event) => setDescription(event.target.value)}
          />
        </div>
      </div>
      <FormProblem text={problem && (messages[problem] ?? (deleting ? labels.errors.notDeleted : labels.errors.notSaved))} />
      <div className={styles.end}>
        {/* Always rendered, unlike the alert above, so a repeated error is still heard. */}
        <div role="alert" className={tok.visuallyHidden}>{refusals > 0 && !parsed.ok && <p key={refusals}>{kmErrorText(parsed.error, BUDGET_LIMITS.amountKm, language)}</p>}</div>
        <MagneticButton type="submit" maxPull={8} icon={<Tick />} pending={pending && !deleting}>{pending && !deleting ? submitting : submit}</MagneticButton>
        <button type="button" className={styles.quiet} disabled={pending} onClick={onCancel}>{labels.cancel}</button>
        {expense && (
          <button
            type="button" className={`${styles.quiet} ${styles.apart}`} aria-disabled={pending || undefined}
            onClick={() => { if (pending) return; setDeleting(true); void send(() => remove(expense)); }}
          >
            {pending && deleting ? labels.deleting : labels.delete}
          </button>
        )}
      </div>
    </form>
  );
}
