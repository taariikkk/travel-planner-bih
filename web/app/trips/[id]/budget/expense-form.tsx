"use client";

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useLanguage } from "../../../components/language-provider";
import { MagneticButton } from "../../../components/tok/magnetic-link";
import tok from "../../../components/tok/tok.module.css";
import form from "../../../components/trips/trip-form.module.css";
import type { Expense, ExpenseCategory, ExpenseRequest } from "../../../lib/api";
import { BUDGET_LIMITS, type ChangeProblem, EXPENSE_CATEGORIES, parseKm } from "../../../lib/budget";
import { formatAmount, formatKm, text } from "../../../lib/i18n";
import styles from "./budget.module.css";
import { FormProblem } from "./form-problem";
import { KmField, kmErrorText } from "./km-field";
import { useSending } from "./use-sending";

type Props = {
  /** The expense being changed; without it the form adds a new one. */
  expense?: Expense;
  /** Id for the form's heading, which names the dialog around it. */
  titleId: string;
  /** Resolves to null once the budget is up to date, or to what went wrong. A `session` problem is the caller's to handle. */
  save(request: ExpenseRequest): Promise<ChangeProblem | null>;
  remove(expense: Expense): Promise<ChangeProblem | null>;
  onCancel(): void;
};

/** Amount and category, and a description for those who want one. Deleting asks first, since it cannot be undone. */
export function ExpenseForm({ expense, titleId, save, remove, onCancel }: Props) {
  const language = useLanguage();
  const labels = text[language].budget;
  const ids = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  const switchedView = useRef(false);
  const [amount, setAmount] = useState(() => (expense ? formatAmount(expense.amountKm, language) : ""));
  const [category, setCategory] = useState<ExpenseCategory | null>(expense?.category ?? null);
  const [description, setDescription] = useState(expense?.description ?? "");
  const [checked, setChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** Counts the submits that found the focus already on the wrong field, where moving it there says nothing. */
  const [refusals, setRefusals] = useState(0);
  const { pending, problem, send, clearProblem } = useSending();

  // The form and the question replace each other, so the focus follows to the heading of the new one.
  useEffect(() => {
    if (switchedView.current) headingRef.current?.focus();
    switchedView.current = false;
  }, [deleting]);

  function switchTo(question: boolean) {
    switchedView.current = true;
    clearProblem();
    setDeleting(question);
  }

  /** Moving the focus reads the field with its error; a field that already has it needs the error said aloud. */
  function pointOut(field: HTMLInputElement | null) {
    if (field && document.activeElement === field) setRefusals((count) => count + 1);
    else field?.focus();
  }

  const parsed = parseKm(amount, BUDGET_LIMITS.amountKm);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setChecked(true);
    clearProblem();
    if (!parsed.ok) return pointOut(amountRef.current);
    if (!category) return pointOut(categoryRef.current);
    void send(() => save({ category, amountKm: parsed.value, description: description.trim() || null, dayNumber: expense?.dayNumber ?? null }));
  }

  const messages: Partial<Record<ChangeProblem["kind"], string>> = {
    invalid: labels.form.errors.invalid,
    "expense-limit": labels.form.errors.expenseLimit,
    "expense-not-found": labels.details.expenseGone,
    "not-found": labels.form.errors.tripGone,
    unsure: labels.form.errors.unsure,
  };
  const problemText = problem && (messages[problem] ?? (deleting ? labels.form.errors.notDeleted : labels.form.errors.notSaved));

  if (expense && deleting) {
    const what = `${expense.description ?? labels.categories[expense.category]}, ${formatKm(expense.amountKm, language)}`;
    return (
      <div className={form.form}>
        <h2 ref={headingRef} id={titleId} tabIndex={-1} aria-describedby={`${ids}-question`} className={form.title}>{labels.form.deleteTitle}</h2>
        <p id={`${ids}-question`} className={`${form.warning} ${styles.question}`}>{labels.form.deleteText(what)}</p>
        <FormProblem text={problemText} />
        <div className={form.actions}>
          {/* Keeping it is the prominent choice, as when a trip is deleted. */}
          <MagneticButton onClick={() => { if (!pending) switchTo(false); }}>{labels.form.keep}</MagneticButton>
          <MagneticButton variant="ghost" pending={pending} onClick={() => void send(() => remove(expense))}>{pending ? labels.form.deleting : labels.form.deleteConfirm}</MagneticButton>
        </div>
      </div>
    );
  }

  const categoryError = checked && !category ? labels.form.errors.category : null;

  return (
    <form className={form.form} noValidate onSubmit={onSubmit} aria-labelledby={titleId}>
      <h2 ref={headingRef} id={titleId} tabIndex={-1} className={form.title}>{expense ? labels.form.editTitle : labels.form.addTitle}</h2>

      <KmField
        label={labels.form.amount} value={amount} max={BUDGET_LIMITS.amountKm} checked={checked} inputRef={amountRef}
        onChange={(next) => { setRefusals(0); setAmount(next); }}
      />

      <fieldset className={form.group}>
        <legend>{labels.form.category}</legend>
        <div className={styles.choices}>
          {EXPENSE_CATEGORIES.map((key, index) => (
            <label key={key} className={styles.choice}>
              <input
                ref={index === 0 ? categoryRef : undefined} type="radio" name={`${ids}-category`} value={key} checked={category === key}
                aria-describedby={categoryError ? `${ids}-category-error` : undefined}
                onChange={() => { setRefusals(0); setCategory(key); }}
              />
              <span className={styles.mark} aria-hidden="true" />
              <span>{labels.categories[key]}</span>
            </label>
          ))}
        </div>
        {categoryError && <p id={`${ids}-category-error`} className={form.fieldError}>{categoryError}</p>}
      </fieldset>

      <div className={form.field}>
        <label htmlFor={`${ids}-description`}>{labels.form.description}</label>
        <div className={form.control}>
          <input
            id={`${ids}-description`} autoComplete="off" maxLength={BUDGET_LIMITS.descriptionLength} placeholder={labels.form.descriptionPlaceholder}
            value={description} onChange={(event) => setDescription(event.target.value)}
          />
        </div>
      </div>

      <FormProblem text={problemText} />
      <div className={form.actions}>
        {/* Always rendered, unlike the alert above, so a repeated error is still heard. */}
        <div role="alert" className={tok.visuallyHidden}>
          {refusals > 0 && <p key={refusals}>{parsed.ok ? categoryError : kmErrorText(parsed.error, BUDGET_LIMITS.amountKm, language)}</p>}
        </div>
        <MagneticButton type="submit" pending={pending}>{pending ? labels.form.saving : labels.form.save}</MagneticButton>
        <button type="button" className={form.quiet} disabled={pending} onClick={onCancel}>{labels.form.cancel}</button>
        {expense && <button type="button" className={`${form.quiet} ${styles.delete}`} disabled={pending} onClick={() => switchTo(true)}>{labels.form.delete}</button>}
      </div>
    </form>
  );
}
