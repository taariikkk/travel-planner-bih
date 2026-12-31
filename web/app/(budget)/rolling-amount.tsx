import type { CSSProperties } from "react";
import { toEur } from "../lib/budget";
import { formatAmount, formatEur, formatKm, type Language, text } from "../lib/i18n";
import tok from "../components/tok/tok.module.css";
import styles from "./budget.module.css";

/** All the figures one below the other. The one that is shown stands in the window of its digit. */
const REEL = "0\n1\n2\n3\n4\n5\n6\n7\n8\n9";

/** An amount whose figures roll to their new places, the last one first. Counted from the end, so that a longer amount keeps them. */
function Rolling({ amount }: { amount: string }) {
  let digits = amount.replace(/\D/g, "").length;
  return (
    <span className={styles.rolling}>
      {[...amount].map((letter, index) => {
        const place = amount.length - index;
        if (!/\d/.test(letter)) return <span key={place}>{letter}</span>;
        digits -= 1;
        return <span key={place} className={styles.digit} data-digit={letter}><span className={styles.reel} style={{ "--digit": letter, "--late": digits } as CSSProperties}>{REEL}</span></span>;
      })}
    </span>
  );
}

type Props = { km: number; language: Language; showEur: boolean; currency?: boolean };

/** An amount at the end of a row, always with both decimals, so that those below each other line up. */
export function RollingAmount({ km, language, showEur, currency = false }: Props) {
  return (
    <>
      <span className={tok.visuallyHidden}>{formatKm(km, language, "always")}{showEur && ` (${formatEur(toEur(km), language)})`}</span>
      <span className={styles.money} aria-hidden="true">
        <span><Rolling amount={formatAmount(km, language, "always")} />{currency && <span className={styles.currency}> {text[language].destinationPage.story.currency}</span>}</span>
        {showEur && <span className={styles.eur}>{formatEur(toEur(km), language)}</span>}
      </span>
    </>
  );
}
