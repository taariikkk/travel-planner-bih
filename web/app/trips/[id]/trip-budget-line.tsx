"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { categoryStyle } from "../../components/budget/category-style";
import { useLanguage } from "../../components/language-provider";
import { Arrow } from "../../components/tok/arrow";
import type { TripBudget } from "../../lib/api";
import { planState } from "../../lib/budget";
import { thinBand } from "../../lib/budget-bands";
import { formatBudgetLine, text } from "../../lib/i18n";
import { getBudget } from "../trip-api";
import styles from "./trip.module.css";

/** The way to the budget of the trip: what is left, and a thin band of what it went on. The link is there at once and the amount follows; without it the link still works. */
export function TripBudgetLine({ id, token }: { id: string; token: string }) {
  const language = useLanguage();
  const [budget, setBudget] = useState<TripBudget | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getBudget(token, id, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted && result.ok) setBudget(result.data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) throw error;
      });
    return () => controller.abort();
  }, [id, token]);

  return (
    <Link href={`/trips/${encodeURIComponent(id)}/budget`} className={styles.budgetLine}>
      <span className={styles.budgetWords}>
        <span>{budget ? formatBudgetLine(planState(budget.plannedKm, budget.totalKm), budget, language) : text[language].budget.name}</span>
        <Arrow size={16} />
      </span>
      {/* What the colours stand for is written where the link leads. */}
      <span className={styles.budgetBand} aria-hidden="true">
        {budget && <span>{thinBand(budget).map(({ category, share }) => <i key={category} style={{ ...categoryStyle(category), flexBasis: `${share * 100}%` }} />)}</span>}
      </span>
    </Link>
  );
}
