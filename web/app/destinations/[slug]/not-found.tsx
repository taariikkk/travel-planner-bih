"use client";

import { useLanguage } from "../../components/language-provider";
import { MagneticLink } from "../../components/tok/magnetic-link";
import { BIH_OUTLINE_PATH, BIH_SIZE } from "../../lib/bih-geo";
import { text } from "../../lib/i18n";
import styles from "./destination.module.css";

/** No destination at this address: the outline of BiH, one sentence and the way to every destination. */
export default function NotFound() {
  const labels = text[useLanguage()].destinationPage.notFound;
  return (
    <main className={styles.message}>
      <svg className={styles.messageOutline} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
        <path d={BIH_OUTLINE_PATH} />
      </svg>
      <div className={styles.messageCopy}>
        <h1>{labels.text}</h1>
        <div className={styles.messageActions}>
          <MagneticLink href="/explore">{labels.link}</MagneticLink>
        </div>
      </div>
    </main>
  );
}
