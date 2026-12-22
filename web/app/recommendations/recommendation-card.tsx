"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FocusEvent, useId, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { Arrow } from "../components/tok/arrow";
import { MagneticLink } from "../components/tok/magnetic-link";
import { easeOutExpo } from "../components/tok/motion-presets";
import { CardPlaceholder } from "../explore/card-placeholder";
import type { Recommendation } from "../lib/api";
import { formatLocation, formatMonths, formatTagLabel, text } from "../lib/i18n";
import { formatRecommendationReason } from "../lib/recommendation-reason";
import styles from "./recommendations.module.css";

type Props = {
  result: Recommendation;
  rank: number;
  featured: boolean;
  active: boolean;
  onActive: (id: string | null) => void;
};

/**
 * A recommendation in the shape of a stone bridge's arch. The first is the wide best match with
 * the whole reasoning; the rest are smaller arches. Hovering or focusing one lights its pin.
 */
export function RecommendationCard({ result, rank, featured, active, onActive }: Props) {
  const language = useLanguage();
  const t = text[language].rec;
  const reduce = useReducedMotion();
  const [imageFailed, setImageFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const number = String(rank).padStart(2, "0");
  const showImage = Boolean(result.imageUrl) && !imageFailed;
  // Curated best months are formatted per language; the stored text is the fallback.
  const bestTime = formatMonths(result.bestMonths, language) ?? result.bestTimeToVisit.trim();
  const reason = formatRecommendationReason(result.reasons, t.recommendationReason, (tag) => formatTagLabel(tag, language));
  const order = rank - 1;

  function onBlur(event: FocusEvent<HTMLElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    onActive(null);
  }

  const reasons = [
    { key: "interests", matched: result.reasons.matchingTags.length > 0, label: t.reasons.interests, extra: result.reasons.matchingTags.map((tag) => formatTagLabel(tag, language)).join(", ") },
    { key: "season", matched: result.reasons.matchesSeason, label: t.reasons.season, extra: "" },
    { key: "budget", matched: result.reasons.matchesBudget, label: t.reasons.budget, extra: "" },
    { key: "duration", matched: result.reasons.matchesDuration, label: t.reasons.duration, extra: "" },
  ];

  return (
    <motion.article
      id={`recommendation-${result.id}`}
      className={styles.card}
      data-featured={featured || undefined}
      data-active={active || undefined}
      onPointerEnter={() => onActive(result.id)}
      onPointerLeave={() => onActive(null)}
      onFocus={() => onActive(result.id)}
      onBlur={onBlur}
      initial={reduce ? false : { opacity: 0, y: 36 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1, delay: 0.2 + order * 0.12, ease: easeOutExpo }}
    >
      <div className={styles.cardArchWrap}>
        <motion.div
          className={styles.cardArch}
          initial={reduce ? false : { clipPath: "circle(0% at 50% 100%)" }}
          animate={{ clipPath: "circle(150% at 50% 100%)" }}
          transition={{ duration: 1.4, delay: 0.25 + order * 0.12, ease: easeOutExpo }}
        >
          <motion.div
            className={styles.cardMedia}
            initial={reduce ? false : { scale: 1.14 }}
            animate={{ scale: 1 }}
            transition={{ duration: 1.8, delay: 0.25 + order * 0.12, ease: easeOutExpo }}
          >
            <div className={styles.cardZoom}>
              {showImage ? (
                <Image
                  src={result.imageUrl!}
                  alt={text[language].explore.imageAlt(result.name)}
                  fill
                  unoptimized
                  sizes={featured ? "(min-width: 1100px) 30vw, 92vw" : "(min-width: 1100px) 22vw, (min-width: 700px) 44vw, 92vw"}
                  className={styles.cardImage}
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <CardPlaceholder type={result.type || "other"} latitude={result.latitude} longitude={result.longitude} />
              )}
            </div>
          </motion.div>
          <span className={styles.cardShade} aria-hidden="true" />
          <span className={styles.cardRank} aria-hidden="true">{number}</span>
          {!featured && <span className={styles.cardGo} aria-hidden="true"><Arrow size={18} /></span>}
        </motion.div>
      </div>

      <div className={styles.cardBody}>
        <p className={styles.cardMeta}>
          {featured && <span className={styles.cardTop}>{t.topPick}</span>}
          <span className={styles.cardRegion}>{formatLocation(result.region, language)}</span>
          <span className={styles.cardScore}><strong>{result.score}</strong> {t.points}</span>
        </p>
        <h3 className={styles.cardTitle}>
          <Link href={`/destinations/${result.slug}`} className={styles.cardLink}>
            <span className={styles.visuallyHidden}>{number}. </span>
            <span>{result.name}</span>
          </Link>
        </h3>
        {featured && <p className={styles.cardReason}>{reason}</p>}
        <ul className={styles.reasons} aria-label={t.why}>
          {reasons.map((item) => (
            <li key={item.key} data-matched={item.matched || undefined}>
              <span className={styles.reasonMark} aria-hidden="true">
                {item.matched
                  ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  : <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M7 12h10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>}
              </span>
              {item.label}
              {featured && item.matched && item.extra ? <span className={styles.reasonExtra}>{item.extra}</span> : null}
              <span className={styles.visuallyHidden}>, {item.matched ? t.matched : t.notMatched}</span>
            </li>
          ))}
        </ul>

        {featured && (
          <>
            <div className={styles.cardActions}>
              <MagneticLink href={`/destinations/${result.slug}`} size="sm">{t.open}</MagneticLink>
              <Link href={`/destinations/${result.slug}#mapa`} className={styles.cardMapLink}>{t.map} <span aria-hidden="true">↗</span></Link>
              <button type="button" className={styles.cardMore} aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen((value) => !value)}>
                {open ? t.less : t.about}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true" data-open={open || undefined}><path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </div>
            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  id={detailsId}
                  className={styles.cardDetails}
                  initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: reduce ? 0.15 : 0.55, ease: easeOutExpo }}
                >
                  <div className={styles.cardDetailsInner}>
                    <p>{result.description}</p>
                    {bestTime && <p><strong>{t.bestTime}</strong>{bestTime}</p>}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {/* The description (and so its source) is only shown on the featured card. */}
        {(showImage && result.imageAttribution) || (featured && result.descriptionAttribution) ? (
          <p className={styles.cardCredits}>
            {showImage && result.imageAttribution && (
              <a href={result.imageAttribution.url} target="_blank" rel="noreferrer">
                {t.photo}: {result.imageAttribution.author} · {result.imageAttribution.license}
                <span aria-hidden="true"> ↗</span>
              </a>
            )}
            {featured && result.descriptionAttribution && (
              <a href={result.descriptionAttribution.url} target="_blank" rel="noreferrer">
                {t.descriptionAttribution} · {result.descriptionAttribution.license}
                <span aria-hidden="true"> ↗</span>
              </a>
            )}
          </p>
        ) : null}
      </div>
    </motion.article>
  );
}
