"use client";

import { useLanguage } from "../components/language-provider";
import tok from "../components/tok/tok.module.css";
import { text } from "../lib/i18n";
import styles from "./explore.module.css";

/** The atlas's own shape while the first results load, so nothing jumps when they arrive. */
export default function Loading() {
  const labels = text[useLanguage()].explore;
  return (
    <main className={styles.page}>
      <p role="status" className={tok.visuallyHidden}>{labels.loading}</p>
      <div className={styles.skeletonHero} aria-hidden="true">
        <div className={tok.grain} />
        <p className={tok.eyebrow}>{labels.eyebrow}</p>
        <h1>
          {labels.title.map((line) => <span key={line}>{line}</span>)}
        </h1>
        <span className={styles.skeletonSearch} />
      </div>
      <div className={styles.skeletonChips} aria-hidden="true">
        {[0, 1, 2, 3].map((chip) => <span key={chip} className={styles.shimmer} />)}
      </div>
      <div className={styles.skeletonGrid} aria-hidden="true">
        {[0, 1, 2, 3].map((card) => (
          <div key={card} className={styles.skeletonCard}>
            <span className={styles.shimmer} />
            <span className={styles.shimmer} />
            <span className={styles.shimmer} />
          </div>
        ))}
      </div>
    </main>
  );
}
