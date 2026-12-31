"use client";

import { memo, type ReactNode, useId } from "react";
import { categoryStyle } from "../components/budget/category-style";
import tok from "../components/tok/tok.module.css";
import type { Expense, TripBudget } from "../lib/api";
import { expenseDays, perPerson } from "../lib/budget";
import type { TripTiming } from "../lib/dashboard";
import { formatExpenseDay, formatKm, keepAmounts, type Language, text } from "../lib/i18n";
import { addDays } from "../lib/trips";
import styles from "./budget.module.css";
import { RollingAmount } from "./rolling-amount";

type Props = {
  budget: Pick<TripBudget, "totalKm" | "travelers" | "startDate"> & { expenses: Expense[] | null };
  /** Stands in place of expenses that have not been read yet. */
  missing: ReactNode;
  timing: TripTiming;
  showEur: boolean;
  language: Language;
  onEdit(expense: Expense, from: HTMLElement): void;
};

/** Every expense under the day it belongs to. Choosing one changes it in the band of its category. */
export const ExpenseDays = memo(function ExpenseDays({ budget: { expenses, totalKm, travelers, startDate }, missing, timing, showEur, language, onEdit }: Props) {
  const { budget } = text[language];
  const labels = budget.details;
  const ids = useId();
  const each = totalKm > 0 ? perPerson(totalKm, travelers) : null;

  return (
    <section className={styles.days} aria-labelledby={ids}>
      <div className={styles.daysHead}>
        <h2 id={ids}>{labels.dayByDay}</h2>
        {expenses === null ? missing : <p>{expenses.length > 0 ? keepAmounts(`${labels.count(expenses.length, each === null ? null : formatKm(each, language))} ${labels.howToEdit}`) : labels.noExpenses}</p>}
      </div>
      <div className={styles.columns}>
        {expenses && expenseDays(expenses, timing).map(({ dayNumber, today, totalKm: dayKm, expenses: own }) => (
          <section key={dayNumber ?? "none"} className={styles.column} data-today={today ? "" : undefined} aria-labelledby={`${ids}-${dayNumber}`}>
            <div className={styles.columnHead}>
              <h3 id={`${ids}-${dayNumber}`}>{today ? budget.today : formatExpenseDay(dayNumber, startDate && dayNumber !== null ? addDays(startDate, dayNumber - 1) : null, language)}</h3>
              {own.length > 0 && <p><RollingAmount km={dayKm} language={language} showEur={showEur} /></p>}
            </div>
            {own.length === 0 ? <p className={styles.none}>{labels.noneThatDay}</p> : (
              <ul className={styles.list}>
                {own.map((expense) => {
                  const category = budget.categories[expense.category];
                  return (
                    <li key={expense.id}>
                      <button type="button" className={styles.expense} style={categoryStyle(expense.category)} data-expense={expense.id} onClick={(event) => onEdit(expense, event.currentTarget)}>
                        <span className={tok.visuallyHidden}>{labels.edit(expense.description ? `${expense.description}, ${category}` : category)}, </span>
                        <span className={styles.dab} title={category} aria-hidden="true" />
                        <span className={styles.what} aria-hidden="true">{expense.description ?? category}</span>
                        <span className={styles.sum}><RollingAmount km={expense.amountKm} language={language} showEur={showEur} /></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </section>
  );
});
