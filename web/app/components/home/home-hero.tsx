"use client";

import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { BIH_SIZE } from "../../lib/bih-geo";
import { MagneticLink } from "../tok/magnetic-link";
import { easeOutExpo } from "../tok/motion-presets";
import type { HomeText } from "./types";
import { easeInOutCubic, useBihWindow } from "./use-bih-window";
import styles from "../../home.module.css";

type Border = { key: keyof HomeText["heroBorders"]; x: number; y: number; side: "top" | "left" | "right" };

// Where each border label sits on the outline (shape units): rivers on three
// sides, the sea at Neum. Water names are set in italic, as on printed maps.
const borders: Border[] = [
  { key: "sava", x: 634, y: 40, side: "top" },
  { key: "drina", x: 972, y: 470, side: "right" },
  { key: "una", x: 44, y: 190, side: "left" },
  { key: "sea", x: 478, y: 846, side: "left" },
];

/**
 * Full-bleed opening shot that holds still on load. Scrolling closes the
 * photo into the outline of Bosnia and Herzegovina, framed by its borders.
 */
export function HomeHero({ t }: { t: HomeText }) {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const shrink = useTransform(scrollYProgress, [0.04, 0.62], [0, 1], { ease: easeInOutCubic });
  const { box, d, clipPath } = useBihWindow(stageRef, shrink);

  const imageScale = useTransform(shrink, [0, 1], [1, 1.08]);
  const shadeOpacity = useTransform(scrollYProgress, [0.2, 0.55], [1, 0.25]);
  const copyY = useTransform(scrollYProgress, [0, 0.4], ["0%", "-24%"]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.32], [1, 0]);
  const outlineOpacity = useTransform(scrollYProgress, [0.42, 0.62], [0, 1]);
  const mapOpacity = useTransform(scrollYProgress, [0.6, 0.78], [0, 1]);
  const mapY = useTransform(scrollYProgress, [0.6, 0.78], [24, 0]);
  const hintOpacity = useTransform(scrollYProgress, [0, 0.06], [1, 0]);

  return (
    <section ref={ref} className={styles.hero} aria-labelledby="hero-title">
      <div ref={stageRef} className={styles.heroStage}>
        <motion.div className={styles.heroFrame} style={reduce ? undefined : { clipPath }}>
          <motion.div
            className={styles.heroImageWrap}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2, ease: "easeOut" }}
          >
            <motion.div className={styles.heroImageScale} style={reduce ? undefined : { scale: imageScale }}>
              <Image src="/sutjeska-dawn-lili-popper.jpg" alt={t.photoAlt} fill sizes="100vw" preload className={styles.heroImage} />
            </motion.div>
          </motion.div>
          <motion.div className={styles.heroShade} style={reduce ? undefined : { opacity: shadeOpacity }} aria-hidden="true" />
          <div className={styles.grain} aria-hidden="true" />
        </motion.div>

        {!reduce && (
          <motion.svg className={styles.heroOutline} style={{ opacity: outlineOpacity }} aria-hidden="true">
            <motion.path d={d} />
          </motion.svg>
        )}

        {!reduce && box && (
          <motion.div
            className={styles.heroBorders}
            style={{ left: box.left, top: box.top, width: box.width, height: box.height, opacity: mapOpacity }}
            aria-hidden="true"
          >
            {borders.map((border) => (
              <span
                key={border.key}
                data-side={border.side}
                style={{ left: `${(border.x / BIH_SIZE.width) * 100}%`, top: `${(border.y / BIH_SIZE.height) * 100}%` }}
              >
                {t.heroBorders[border.key]}
              </span>
            ))}
          </motion.div>
        )}

        <motion.div className={styles.heroCopy} style={reduce ? undefined : { y: copyY, opacity: copyOpacity }}>
          <h1 id="hero-title" className={styles.heroTitle}>
            {t.hero.map((line, index) => (
              <span key={line} className={styles.lineMask}>
                <motion.span
                  className={styles.line}
                  initial={reduce ? false : { y: "110%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 1.2, delay: 0.35 + index * 0.12, ease: easeOutExpo }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.div
            className={styles.heroAside}
            initial={reduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.95, ease: easeOutExpo }}
          >
            <p>{t.heroDescription}</p>
            <div className={styles.actions}>
              <MagneticLink href="/register" className={styles.heroButton}>{t.findTrip}</MagneticLink>
              <MagneticLink href="/explore" variant="ghost" className={styles.heroButton}>{t.exploreAll}</MagneticLink>
            </div>
          </motion.div>
        </motion.div>

        {!reduce && (
          <motion.div className={styles.heroMapCopy} style={{ opacity: mapOpacity, y: mapY }}>
            <span>{t.heroMapTitle}</span>
            <p>{t.heroMapLine}</p>
          </motion.div>
        )}

        <p className={styles.heroCredit}>
          <span>{t.heroPlace}</span>
          <small>{t.photoCaption}</small>
        </p>

        <motion.div
          className={styles.scrollHint}
          aria-hidden="true"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5, duration: 0.8 }}
        >
          <motion.span style={reduce ? undefined : { opacity: hintOpacity }}>
            {t.scrollHint}
            <i />
          </motion.span>
        </motion.div>
      </div>
    </section>
  );
}
