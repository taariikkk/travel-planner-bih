"use client";

import { useId } from "react";
import { PhotoCredit } from "../components/tok/photo-credit";
import { useLanguage } from "../components/language-provider";
import { text } from "../lib/i18n";
import { INTERESTS } from "../lib/recommendation-choice";
import { interestPhotos } from "./interest-photos";
import styles from "./recommendations.module.css";

/** The credits of the landscapes once more, with links: on the photos themselves a link would stand inside a button. */
export function LandscapeCredits() {
  const t = text[useLanguage()].rec;
  const id = useId();
  return (
    <section className={styles.credits} aria-labelledby={id}>
      <h2 id={id}>{t.landscapePhotosTitle}</h2>
      <ul>
        {INTERESTS.map((interest) => (
          <li key={interest}><PhotoCredit label={t.landscapePhotos[interest]} credit={interestPhotos[interest]} /></li>
        ))}
      </ul>
      <p>{t.landscapePhotosNote}</p>
    </section>
  );
}
