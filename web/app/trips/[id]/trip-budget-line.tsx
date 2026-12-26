"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import { Arrow } from "../../components/tok/arrow";
import type { TripBudget } from "../../lib/api";
import { formatPlanUse, text } from "../../lib/i18n";
import { getBudget } from "../trip-api";
import styles from "./trip.module.css";

/** The way to the trip's budget. The link is there at once and the amount follows; without it the link still works. */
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
      <span>{text[language].budget.name}{budget && `: ${formatPlanUse(budget.totalKm, budget.plannedKm, language)}`}</span>
      <Arrow size={16} />
    </Link>
  );
}
