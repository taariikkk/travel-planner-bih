"use client";

import { useLanguage } from "../components/language-provider";
import { MagneticButton, MagneticLink } from "../components/tok/magnetic-link";
import { BIH_OUTLINE_PATH, BIH_SIZE } from "../lib/bih-geo";
import { text } from "../lib/i18n";
import styles from "./explore.module.css";

/** Search is down: say so plainly and offer a retry or the way home. */
export default function ErrorPage({ reset }: { reset: () => void }) {
  const labels = text[useLanguage()].explore;
  return (
    <main className={`${styles.page} ${styles.errorScreen}`}>
      <svg className={styles.errorOutline} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
        <path d={BIH_OUTLINE_PATH} />
      </svg>
      <div className={styles.errorCopy}>
        <h1>{labels.errorTitle}</h1>
        <p>{labels.errorText}</p>
        <div className={styles.errorActions}>
          <MagneticButton onClick={reset}>{labels.retry}</MagneticButton>
          <MagneticLink href="/" variant="ghost">{labels.backHome}</MagneticLink>
        </div>
      </div>
    </main>
  );
}
