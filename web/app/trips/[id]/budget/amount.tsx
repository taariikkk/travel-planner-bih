"use client";

import { useLanguage } from "../../../components/language-provider";
import { toEur } from "../../../lib/budget";
import { formatEur, formatKm } from "../../../lib/i18n";
import styles from "./budget.module.css";

/** An amount at the end of a row: always with both decimals, so the amounts below each other line up. */
export function Amount({ km, showEur }: { km: number; showEur: boolean }) {
  const language = useLanguage();
  return (
    <span className={styles.amount}>
      {formatKm(km, language, "always")}
      {showEur && <> <span className={styles.amountEur}>{formatEur(toEur(km), language)}</span></>}
    </span>
  );
}
