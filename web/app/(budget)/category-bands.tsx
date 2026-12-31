"use client";

import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { categoryStyle } from "../components/budget/category-style";
import tok from "../components/tok/tok.module.css";
import type { CategoryTotal, Expense, ExpenseCategory } from "../lib/api";
import { EXPENSE_CATEGORIES } from "../lib/budget";
import { formatExpenseDay, type Language, text } from "../lib/i18n";
import { addDays } from "../lib/trips";
import { ItineraryIcon } from "../trips/[id]/itinerary-icon";
import styles from "./budget.module.css";
import { RollingAmount } from "./rolling-amount";

export type BandActions = {
  /** Opens or closes the expenses of a category; while a form is open, moves it here. */
  onToggle(category: ExpenseCategory): void;
  /** Opens a new form here, or closes the one that is open. */
  onAdd(category: ExpenseCategory, from: HTMLElement): void;
  onEdit(expense: Expense, from: HTMLElement): void;
};

type Props = {
  byCategory: readonly CategoryTotal[];
  /** Null until they have been read, which on the page of all budgets waits for a band to be opened. */
  expenses: readonly Expense[] | null;
  missing: ReactNode;
  startDate: string | null;
  today: number | null;
  open: ExpenseCategory | null;
  /** Holds the form for as long as it is open, wherever that is. */
  form: { category: ExpenseCategory; host: HTMLElement } | null;
  sending: boolean;
  showEur: boolean;
  language: Language;
  actions: BandActions;
};

/** A band for every category, as long as what was spent on it. Each opens for its expenses, or for the form. */
export function CategoryBands({ byCategory, expenses, missing, startDate, today, open, form, sending, showEur, language, actions }: Props) {
  const { budget } = text[language];
  const labels = budget.details;
  const ids = useId();

  return (
    <ul className={styles.bands} data-part="bands" aria-label={labels.byCategory}>
      {byCategory.map(({ category, amountKm }) => {
        const writing = form?.category === category;
        const opened = form ? writing : open === category;
        const name = budget.categories[category];
        const words = (
          <>
            <span className={styles.name} data-part="name">{name}</span>
            {amountKm > 0
              ? <span data-part="amount"><RollingAmount km={amountKm} language={language} showEur={showEur} currency /></span>
              : <span className={tok.visuallyHidden}>{labels.noneThatDay}</span>}
          </>
        );
        return (
          <li key={category} className={styles.band} data-part="band" data-category={category} data-writing={writing ? "" : undefined} style={categoryStyle(category)}>
            <BandPaint />
            <button type="button" className={styles.header} data-part="header" aria-expanded={opened} aria-controls={`${ids}-${category}`} onClick={() => actions.onToggle(category)}>
              <span className={styles.text}>{words}</span>
              <span className={`${styles.text} ${styles.ink}`} data-part="ink" aria-hidden="true">{words}</span>
            </button>
            <button
              type="button" className={styles.plus} aria-label={writing ? labels.closeForm : labels.addTo(name)} aria-disabled={(writing && sending) || undefined}
              onClick={(event) => actions.onAdd(category, event.currentTarget)}
            >
              <ItineraryIcon name="plus" />
            </button>
            <div id={`${ids}-${category}`} className={styles.body} data-part="slot" data-open={opened ? "" : undefined} inert={!opened}>
              <div data-part="inside">
                {writing && form ? <FormSlot host={form.host} /> : expenses === null ? opened && missing : (
                  <CategoryExpenses expenses={expenses.filter((expense) => expense.category === category)} startDate={startDate} today={today} showEur={showEur} language={language} onEdit={actions.onEdit} />
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The same bands before anything is known, so that nothing moves when it is. */
export function EmptyBands({ language }: { language: Language }) {
  return (
    <ul className={styles.bands} data-part="bands">
      {EXPENSE_CATEGORIES.map((category) => (
        <li key={category} className={styles.band} data-part="band" style={categoryStyle(category)}>
          <BandPaint />
          <div className={styles.header} data-part="header">
            <span className={styles.text}><span className={styles.name} data-part="name">{text[language].budget.categories[category]}</span></span>
            <span className={`${styles.text} ${styles.ink}`} data-part="ink" />
          </div>
          <div className={styles.body} data-part="slot"><div data-part="inside" /></div>
        </li>
      ))}
    </ul>
  );
}

function BandPaint() {
  return (
    <svg className={styles.paint} aria-hidden="true">
      <path className={styles.track} data-part="track" />
      <path className={styles.ghost} data-part="ghost" />
      <path className={styles.fill} data-part="fill" />
      <path className={styles.light} data-part="line" />
    </svg>
  );
}

/** The form moves here with everything that is written in it. Moving an element takes its focus away, so it is given back. */
function FormSlot({ host }: { host: HTMLElement }) {
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    slot.current?.append(host);
    host.querySelector("input")?.focus({ preventScroll: true });
  }, [host]);
  return <div ref={slot} className={styles.writing} />;
}

type ExpensesProps = Pick<Props, "startDate" | "today" | "showEur" | "language"> & { expenses: readonly Expense[]; onEdit: BandActions["onEdit"] };

function CategoryExpenses({ expenses, startDate, today, showEur, language, onEdit }: ExpensesProps) {
  const { budget } = text[language];
  if (expenses.length === 0) return <p className={styles.none}>{budget.details.noneYet}</p>;
  return (
    <ul className={styles.list}>
      {expenses.map((expense) => {
        const { id, category, description, dayNumber, amountKm } = expense;
        const what = description ?? budget.categories[category];
        return (
          <li key={id}>
            <button type="button" className={styles.spent} data-expense={id} onClick={(event) => onEdit(expense, event.currentTarget)}>
              <span className={tok.visuallyHidden}>{budget.details.edit(what)}, </span>
              <span className={styles.what} aria-hidden="true">{what}</span>
              <span className={styles.day}>{dayNumber !== null && dayNumber === today ? budget.today : formatExpenseDay(dayNumber, startDate && dayNumber !== null ? addDays(startDate, dayNumber - 1) : null, language)}</span>
              <span className={styles.sum}><RollingAmount km={amountKm} language={language} showEur={showEur} /></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
