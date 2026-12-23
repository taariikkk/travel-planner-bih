"use client";

import Image from "next/image";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { useAuth } from "../components/auth-provider";
import { useLanguage } from "../components/language-provider";
import { MagneticLink } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { text } from "../lib/i18n";
import styles from "./explore.module.css";

/** Closing invitation: undecided visitors go to the recommendation wizard instead of searching. */
export function ExploreClosing() {
  const labels = text[useLanguage()].explore.closing;
  const { status } = useAuth();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleInView = useInView(titleRef, { once: true, amount: 0.6 });
  const shown = Boolean(reduce) || titleInView;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const imageY = useTransform(scrollYProgress, [0, 1], ["-8%", "8%"]);
  const signedIn = status === "authenticated";

  return (
    <section ref={ref} className={styles.closing} aria-labelledby="explore-closing-title">
      <div className={styles.closingInner}>
        <figure className={styles.closingFigure}>
          <motion.div
            className={styles.closingArch}
            initial={reduce ? false : { clipPath: "circle(0% at 50% 100%)" }}
            whileInView={{ clipPath: "circle(150% at 50% 100%)" }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 1.6, ease: easeOutExpo }}
          >
            <motion.div className={styles.closingImage} style={reduce ? undefined : { y: imageY }}>
              <Image src="/javor-nikola-knezevic.jpg" alt={labels.photoAlt} fill sizes="(min-width: 900px) 40vw, 90vw" className={styles.closingPhoto} />
            </motion.div>
          </motion.div>
          <figcaption className={styles.closingCredit}>{labels.credit}</figcaption>
        </figure>

        <div className={styles.closingCopy}>
          <h2 ref={titleRef} id="explore-closing-title" className={styles.closingTitle}>
            {labels.title.map((line, index) => (
              <span key={line} className={tok.lineMask}>
                <motion.span
                  className={tok.line}
                  initial={reduce ? false : { y: LINE_HIDDEN }}
                  animate={{ y: shown ? "0%" : LINE_HIDDEN }}
                  transition={{ duration: 1.2, delay: 0.1 + index * 0.12, ease: easeOutExpo }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h2>
          <motion.div
            className={styles.closingAside}
            initial={reduce ? false : { opacity: 0, y: 20 }}
            animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
            transition={{ duration: 1, delay: 0.45, ease: easeOutExpo }}
          >
            <p>{labels.text}</p>
            <MagneticLink href={signedIn ? "/recommendations" : "/register"}>{signedIn ? labels.ctaUser : labels.ctaGuest}</MagneticLink>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
