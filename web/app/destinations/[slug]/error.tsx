"use client";

import { useLanguage } from "../../components/language-provider";
import { MagneticButton, MagneticLink } from "../../components/tok/magnetic-link";
import { BIH_OUTLINE_PATH, BIH_SIZE } from "../../lib/bih-geo";
import { text } from "../../lib/i18n";
import styles from "./destination.module.css";

/**
 * The destination could not be loaded: say so plainly and offer a retry or the way back to Explore.
 * retry() fetches the segment again (Next 16.3+); reset() would only re-render the failed result.
 */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = text[useLanguage()];
  return (
    <main className={styles.message}>
      <svg className={styles.messageOutline} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
        <path d={BIH_OUTLINE_PATH} />
      </svg>
      <div className={styles.messageCopy}>
        <h1>{t.destination.errorTitle}</h1>
        <p>{t.destination.errorText}</p>
        <div className={styles.messageActions}>
          <MagneticButton onClick={() => retry()}>{t.destination.retry}</MagneticButton>
          <MagneticLink href="/explore" variant="ghost">{t.destinationPage.closing.backToExplore}</MagneticLink>
        </div>
      </div>
    </main>
  );
}
