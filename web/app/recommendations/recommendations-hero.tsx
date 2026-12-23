"use client";

import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { text } from "../lib/i18n";
import styles from "./recommendations.module.css";

/**
 * Opening shot: the spring of the Buna at Blagaj. The photo holds still on load; scrolling bends
 * its lower edge into a shallow arch while the picture sinks into the night, as on Istraži.
 */
export function RecommendationsHero({ onStart }: { onStart: () => void }) {
  const t = text[useLanguage()].rec;
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  const radius = useTransform(scrollYProgress, [0, 0.75], ["0% 0%", "50% 16%"]);
  const keylineOpacity = useTransform(scrollYProgress, [0.05, 0.4], [0, 1]);
  const imageY = useTransform(scrollYProgress, [0, 1], ["0%", "16%"]);
  const imageScale = useTransform(scrollYProgress, [0, 1], [1.02, 1.1]);
  const nightOpacity = useTransform(scrollYProgress, [0.1, 0.8], [0, 0.6]);
  const copyY = useTransform(scrollYProgress, [0, 0.55], ["0%", "-14%"]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.55], [1, 0]);
  const copyPointer = useTransform(copyOpacity, (opacity): "none" | "auto" => (opacity < 0.15 ? "none" : "auto"));

  const reveal = (delay: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 1, delay, ease: easeOutExpo },
  });

  return (
    <section ref={ref} className={styles.hero} aria-labelledby="recommendations-title">
      <motion.div
        className={styles.heroFrame}
        style={reduce ? undefined : { borderBottomLeftRadius: radius, borderBottomRightRadius: radius }}
      >
        <motion.div
          className={styles.heroImageWrap}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
        >
          <motion.div className={styles.heroImageMove} style={reduce ? undefined : { y: imageY, scale: imageScale }}>
            <Image src="/rec-blagaj-mujo-hasanovic.jpg" alt={t.photoAlt} fill sizes="100vw" preload className={styles.heroImage} />
          </motion.div>
        </motion.div>
        <div className={styles.heroShade} aria-hidden="true" />
        {!reduce && <motion.div className={styles.heroNight} style={{ opacity: nightOpacity }} aria-hidden="true" />}
        <div className={tok.grain} aria-hidden="true" />
        {!reduce && <motion.span className={styles.heroKeyline} style={{ opacity: keylineOpacity }} aria-hidden="true" />}
      </motion.div>

      <motion.div className={styles.heroCopy} style={reduce ? undefined : { y: copyY, opacity: copyOpacity, pointerEvents: copyPointer }}>
        <motion.p
          className={tok.eyebrow}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
        >
          {t.eyebrow}
        </motion.p>
        <h1 id="recommendations-title" className={styles.heroTitle}>
          {t.title.map((line, index) => (
            <span key={line} className={tok.lineMask}>
              <motion.span
                className={tok.line}
                initial={reduce ? false : { y: LINE_HIDDEN }}
                animate={{ y: "0%" }}
                transition={{ duration: 1.2, delay: 0.35 + index * 0.12, ease: easeOutExpo }}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>
        <div className={styles.heroLower}>
          <motion.p className={styles.heroDescription} {...reveal(0.85)}>{t.description}</motion.p>
          <motion.div {...reveal(1)}>
            <MagneticButton onClick={onStart}>{t.start}</MagneticButton>
          </motion.div>
        </div>
      </motion.div>

      <p className={styles.heroCredit}>
        <span>{t.photoPlace}</span>
        <small>{t.photoCaption}</small>
      </p>
    </section>
  );
}
