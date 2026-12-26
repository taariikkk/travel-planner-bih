"use client";

import { useLanguage } from "../../../components/language-provider";
import type { Expense } from "../../../lib/api";
import { text } from "../../../lib/i18n";
import { Amount } from "./amount";
import styles from "./budget.module.css";

type Props = { expenses: readonly Expense[]; showEur: boolean; onOpen(expense: Expense): void };

/** The expenses, newest first. A row opens the form that changes or deletes it. */
export function ExpenseList({ expenses, showEur, onOpen }: Props) {
  const labels = text[useLanguage()].budget;
  if (expenses.length === 0) return <p className={styles.empty}>{labels.details.noExpenses}</p>;
  return (
    <ul className={styles.expenses}>
      {expenses.map((expense) => (
        <li key={expense.id}>
          <button type="button" className={styles.expense} aria-haspopup="dialog" onClick={() => onOpen(expense)}>
            <span className={styles.expenseName}>
              {expense.description ?? labels.categories[expense.category]}
              {expense.description && <> <span className={styles.expenseCategory}>{labels.categories[expense.category]}</span></>}
            </span>
            <Amount km={expense.amountKm} showEur={showEur} />
            <svg className={styles.open} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </li>
      ))}
    </ul>
  );
}
