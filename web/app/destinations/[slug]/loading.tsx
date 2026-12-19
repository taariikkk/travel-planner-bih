"use client";

import { useLanguage } from "../../components/language-provider";
import tok from "../../components/tok/tok.module.css";
import { BIH_OUTLINE_PATH, BIH_SIZE } from "../../lib/bih-geo";
import { text } from "../../lib/i18n";
import styles from "./destination.module.css";

/** The arrival's night stage while the destination loads: a faint outline of BiH and a bar where the name will be. */
export default function Loading() {
  const labels = text[useLanguage()].destination;
  return (
    <main className={styles.loading}>
      <p role="status" className={tok.visuallyHidden}>{labels.loading}</p>
      <svg className={styles.loadingOutline} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
        <path d={BIH_OUTLINE_PATH} />
      </svg>
      <div className={styles.loadingCopy} aria-hidden="true">
        <span className={styles.loadingLine} />
        <span className={styles.loadingName} />
        <span className={styles.loadingLine} data-short="" />
      </div>
    </main>
  );
}
