"use client";

import type { CSSProperties } from "react";
import { useLanguage } from "../../../components/language-provider";
import type { CategoryTotal } from "../../../lib/api";
import { categoryShares } from "../../../lib/budget";
import { text } from "../../../lib/i18n";
import { Amount } from "./amount";
import styles from "./budget.module.css";

/** What went on each category. All five always stand here, so an empty one says that nothing was spent on it. */
export function CategoryBars({ byCategory, showEur }: { byCategory: readonly CategoryTotal[]; showEur: boolean }) {
  const labels = text[useLanguage()].budget;
  return (
    <ul className={styles.categories}>
      {categoryShares(byCategory).map(({ category, amountKm, percent }) => (
        <li key={category} className={styles.category} data-empty={amountKm > 0 ? undefined : ""}>
          <span className={styles.categoryName}>{labels.categories[category]}</span>
          {amountKm > 0 && <span className={styles.percent}>{labels.percent(percent)}</span>}
          <Amount km={amountKm} showEur={showEur} />
          {/* Never thinner than its rounded end, so a small category still shows. */}
          <span className={styles.bar} style={{ "--share": amountKm > 0 ? Math.max(percent, 2) : 0 } as CSSProperties} aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}
