"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useInView, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Arrow } from "../tok/arrow";
import { MagneticLink } from "../tok/magnetic-link";
import { easeOutExpo } from "../tok/motion-presets";
import type { HomeText } from "./types";
import { easeInOutCubic, useBihWindow } from "./use-bih-window";
import styles from "../../home.module.css";

/**
 * The mirror of the opening: evening at the bridge arrives inside the outline
 * of the country, then opens up to fill the screen for the closing words.
 * Once it has opened, a still-camera loop of the same frame takes over, so only
 * the river and the lamps move. With reduced motion the photo stays.
 */
export function Closing({ t }: { t: HomeText }) {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduce = useReducedMotion();
  const near = useInView(ref, { margin: "50% 0px 50% 0px" });
  const [playing, setPlaying] = useState(false);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const grow = useTransform(scrollYProgress, [0.02, 0.62], [1, 0], { ease: easeInOutCubic });
  const { d, clipPath } = useBihWindow(stageRef, grow, { offsetY: 0, compactOffsetY: -0.04 });
  const outlineOpacity = useTransform(scrollYProgress, [0, 0.3], [1, 0]);
  const imageScale = useTransform(grow, [0, 1], [1, 1.08]);
  const [open, setOpen] = useState(false);

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    if (value > 0.56) setOpen(true);
  });
  const shown = reduce || open;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (open && near) {
      // Autoplay can still be refused (data saver, low power mode); the photo underneath stays then.
      video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [open, near]);

  return (
    <section ref={ref} className={styles.closing} aria-labelledby="closing-title">
      <div ref={stageRef} className={styles.closingStage}>
        <motion.div className={styles.closingFrame} style={reduce ? undefined : { clipPath }}>
          <motion.div className={styles.closingImage} style={reduce ? undefined : { scale: imageScale }}>
            <Image src="/mostar-dusk-christian-lue.jpg" alt={t.closingAlt} fill sizes="100vw" />
            {!reduce && (
              <video
                ref={videoRef}
                className={styles.closingVideo}
                data-playing={playing || undefined}
                muted
                loop
                playsInline
                preload={near ? "auto" : "none"}
                aria-hidden="true"
                onPlaying={() => setPlaying(true)}
              >
                <source src="/mostar-dusk-christian-lue.mp4" type="video/mp4" />
              </video>
            )}
          </motion.div>
          <div className={styles.closingShade} aria-hidden="true" />
          <div className={styles.grain} aria-hidden="true" />
        </motion.div>

        {!reduce && (
          <motion.svg className={styles.heroOutline} style={{ opacity: outlineOpacity }} aria-hidden="true">
            <motion.path d={d} />
          </motion.svg>
        )}

        <div className={styles.closingCopy}>
          <h2 id="closing-title" className={styles.closingTitle}>
            {t.closing.map((line, index) => (
              <span key={line} className={styles.lineMask}>
                <motion.span
                  className={styles.line}
                  initial={false}
                  animate={{ y: shown ? "0%" : "110%" }}
                  transition={{ duration: 1.1, delay: shown ? index * 0.12 : 0, ease: easeOutExpo }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h2>
          <motion.div
            className={styles.closingBody}
            initial={false}
            animate={{ opacity: shown ? 1 : 0, y: shown ? 0 : 18 }}
            transition={{ duration: 0.9, delay: shown ? 0.3 : 0, ease: easeOutExpo }}
          >
            <p>{t.closingText}</p>
            <div className={styles.actions}>
              <MagneticLink href="/register">{t.startExploring}</MagneticLink>
            </div>
          </motion.div>
        </div>

        <p className={styles.closingCredit}>
          <span>{t.closingPlace}</span>
          <small>{t.closingCaption}</small>
        </p>

        <footer className={styles.footer}>
          <span className={styles.footerBrand}>Travel Planner <strong>BiH</strong></span>
          <span>{t.footer}</span>
          <Link href="/login" className={styles.footerLink}>{t.existingAccount} <Arrow size={16} /></Link>
        </footer>
      </div>
    </section>
  );
}
