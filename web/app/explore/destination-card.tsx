"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { type FocusEvent, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { Arrow } from "../components/tok/arrow";
import { easeOutExpo } from "../components/tok/motion-presets";
import type { DestinationSearchItem } from "../lib/api";
import { formatDestinationType, formatRegion, text } from "../lib/i18n";
import { CardPlaceholder } from "./card-placeholder";
import { useExplore } from "./explore-context";
import styles from "./destination-card.module.css";

type Props = { item: DestinationSearchItem; index: number };

/**
 * A result in the shape of a stone bridge's arch. Hovering or focusing it lights its pin on the
 * atlas, and a pin lights its card the same way.
 */
export function DestinationCard({ item, index }: Props) {
  const language = useLanguage();
  const labels = text[language].explore;
  const extras = text[language].destinationExtras;
  const { activeId, setActiveId } = useExplore();
  const reduce = useReducedMotion();
  const [imageFailed, setImageFailed] = useState(false);
  const active = activeId === item.id;
  const delay = Math.min(0.3, (index % 2) * 0.08 + Math.floor(index / 2) * 0.04);
  const reveal = { once: true, amount: 0.25 } as const;
  const number = String(index + 1).padStart(2, "0");

  function onBlur(event: FocusEvent<HTMLElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    setActiveId(null);
  }

  return (
    <article
      className={styles.card}
      data-active={active || undefined}
      onPointerEnter={() => setActiveId(item.id)}
      onPointerLeave={() => setActiveId(null)}
      onFocus={() => setActiveId(item.id)}
      onBlur={onBlur}
    >
      <div className={styles.archWrap}>
        <motion.div
          className={styles.arch}
          initial={reduce ? false : { clipPath: "circle(0% at 50% 100%)" }}
          whileInView={{ clipPath: "circle(150% at 50% 100%)" }}
          viewport={reveal}
          transition={{ duration: 1.4, delay, ease: easeOutExpo }}
        >
          <motion.div
            className={styles.media}
            initial={reduce ? false : { scale: 1.14 }}
            whileInView={{ scale: 1 }}
            viewport={reveal}
            transition={{ duration: 1.8, delay, ease: easeOutExpo }}
          >
            <div className={styles.zoom}>
              {item.imageUrl && !imageFailed ? (
                <Image
                  src={item.imageUrl}
                  alt={labels.imageAlt(item.name)}
                  fill
                  unoptimized
                  sizes="(min-width: 1280px) 28vw, (min-width: 700px) 44vw, 92vw"
                  className={styles.image}
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <CardPlaceholder type={item.type} latitude={item.latitude} longitude={item.longitude} />
              )}
            </div>
          </motion.div>
          <span className={styles.shade} aria-hidden="true" />
          <span className={styles.go} aria-hidden="true"><Arrow size={18} /></span>
        </motion.div>
      </div>

      <div className={styles.body}>
        <p className={styles.meta}>
          <span className={styles.number}>{number}</span>
          <span className={styles.metaText}>
            {formatDestinationType(item.type, language)}
            {item.region ? ` · ${formatRegion(item.region, language)}` : ""}
          </span>
          <span className={styles.badge} data-source={item.source === "manual" ? "curated" : "imported"}>
            {item.source === "manual" ? labels.curated : labels.imported}
          </span>
        </p>
        <h3 className={styles.title}>
          <Link href={`/destinations/${item.slug}`} className={styles.link}>
            <span>{item.name}</span>
          </Link>
        </h3>
        <p className={styles.description} data-empty={item.description ? undefined : ""}>
          {item.description || extras.descriptionEmpty}
        </p>
        {(item.imageAttribution && item.imageUrl && !imageFailed) || item.descriptionAttribution ? (
          <p className={styles.credits}>
            {item.imageAttribution && item.imageUrl && !imageFailed && (
              <a href={item.imageAttribution.url} target="_blank" rel="noreferrer">
                {labels.photo}: {item.imageAttribution.author} · {item.imageAttribution.license}
                <span aria-hidden="true"> ↗</span>
              </a>
            )}
            {item.descriptionAttribution && (
              <a href={item.descriptionAttribution.url} target="_blank" rel="noreferrer">
                {extras.descriptionAttribution} · {item.descriptionAttribution.license}
                <span aria-hidden="true"> ↗</span>
              </a>
            )}
          </p>
        ) : null}
      </div>
    </article>
  );
}
