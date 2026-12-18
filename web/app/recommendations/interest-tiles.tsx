"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo } from "../components/tok/motion-presets";
import { text } from "../lib/i18n";
import { interestPhotos } from "./interest-photos";
import styles from "./recommendations.module.css";

type Props = { selected: readonly string[]; onToggle: (interest: string) => void };

/** Step 1: every interest is an arch with a photograph from BiH; chosen arches light up in jade. */
export function InterestTiles({ selected, onToggle }: Props) {
  const t = text[useLanguage()].rec;
  const reduce = useReducedMotion();
  const places: Record<string, readonly [string, string]> = t.interestPhotos;

  return (
    <ul className={styles.tiles}>
      {t.interestOptions.map(([value, label], index) => {
        const photo = interestPhotos[value];
        const [place, alt] = places[value] ?? [label, ""];
        const chosen = selected.includes(value);
        return (
          <motion.li
            key={value}
            className={styles.tileItem}
            initial={reduce ? false : { opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.08 + index * 0.05, ease: easeOutExpo }}
          >
            <button type="button" className={styles.tile} aria-pressed={chosen} onClick={() => onToggle(value)}>
              <span className={styles.tileArch}>
                <motion.span
                  className={styles.tileReveal}
                  initial={reduce ? false : { clipPath: "circle(0% at 50% 100%)" }}
                  animate={{ clipPath: "circle(150% at 50% 100%)" }}
                  transition={{ duration: 1.3, delay: 0.1 + index * 0.05, ease: easeOutExpo }}
                >
                  {photo && (
                    <span className={styles.tileZoom}>
                      <Image src={photo.src} alt={alt} fill sizes="(min-width: 960px) 22vw, 46vw" className={styles.tileImage} />
                    </span>
                  )}
                  <span className={styles.tileShade} aria-hidden="true" />
                </motion.span>
                <span className={styles.tileCheck} aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <motion.path
                      d="m5 12.5 4.5 4.5L19 7.5"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={false}
                      animate={{ pathLength: chosen ? 1 : 0 }}
                      transition={reduce ? { duration: 0 } : { duration: 0.45, delay: chosen ? 0.12 : 0, ease: easeOutExpo }}
                    />
                  </svg>
                </span>
              </span>
              <span className={styles.tileLabel}>{label}</span>
            </button>
            {photo && (
              <p className={styles.tileCredit}>
                {place} ·{" "}
                <a href={photo.url} target="_blank" rel="noreferrer">
                  {photo.author}, {photo.source}{photo.license ? ` (${photo.license})` : ""}
                </a>
              </p>
            )}
          </motion.li>
        );
      })}
    </ul>
  );
}
