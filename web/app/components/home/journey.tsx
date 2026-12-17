"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { buildExploreHref } from "../../explore/search-params";
import { easeOutExpo } from "./motion-presets";
import type { HomeText } from "./types";
import styles from "../../home.module.css";

type Chapter = HomeText["chapters"][number];

// The trigger sits on the parent: a fully clipped element never reports as visible.
const archReveal = {
  hidden: { clipPath: "inset(100% 0% 0% 0% round 999px 999px 0px 0px)" },
  shown: { clipPath: "inset(0% 0% 0% 0% round 999px 999px 0px 0px)" },
};

function useWideLayout() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 960px) and (prefers-reduced-motion: no-preference)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
}

function ChapterPanel({ chapter, index, total, progress, wide, placesLabel }: { chapter: Chapter; index: number; total: number; progress: MotionValue<number>; wide: boolean; placesLabel: string }) {
  const center = (index + 0.5) / total;
  const imageX = useTransform(progress, [center - 0.5, center + 0.5], ["-12%", "12%"]);
  const reduce = useReducedMotion();

  return (
    <motion.article
      className={styles.chapter}
      aria-labelledby={`chapter-${chapter.key}`}
      initial={reduce ? false : "hidden"}
      whileInView="shown"
      viewport={{ once: true, amount: 0.3 }}
    >
      <motion.div className={styles.archFrame} variants={archReveal} transition={{ duration: 1.4, ease: easeOutExpo }}>
        <motion.div className={styles.archImage} style={wide ? { x: imageX } : undefined}>
          <Image src={chapter.image} alt={chapter.alt} fill sizes="(min-width: 960px) 34vw, 86vw" />
        </motion.div>
      </motion.div>
      <div className={styles.chapterText}>
        <h3 id={`chapter-${chapter.key}`}>{chapter.title}</h3>
        <p>{chapter.description}</p>
        <p className={styles.placesLabel}>{placesLabel}</p>
        <ul className={styles.places}>
          {chapter.places.map((place) => (
            <li key={place}><Link href={buildExploreHref({ q: place })}>{place}</Link></li>
          ))}
        </ul>
        <small className={styles.credit}>{chapter.credit}</small>
      </div>
    </motion.article>
  );
}

/**
 * Pinned horizontal journey on wide screens: vertical scroll moves a track of
 * chapters sideways while a river line draws itself underneath.
 */
export function Journey({ t }: { t: HomeText }) {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const wide = useWideLayout();
  const [distance, setDistance] = useState(0);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.3 });
  const x = useTransform(smooth, (value) => -value * distance);
  const [active, setActive] = useState(0);
  const total = t.chapters.length;

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    setActive(Math.min(total - 1, Math.max(0, Math.round(value * (total - 1)))));
  });

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !wide) return;
    const measure = () => setDistance(Math.max(0, track.scrollWidth - window.innerWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [wide]);

  return (
    <section
      ref={sectionRef}
      className={`${styles.journey} ${wide ? styles.journeyPinned : ""}`}
      style={wide ? { height: `calc(${distance}px + 100svh)` } : undefined}
      aria-labelledby="journey-title"
    >
      <div className={styles.journeySticky}>
        <motion.div ref={trackRef} className={styles.journeyTrack} style={wide ? { x } : undefined}>
          <header className={styles.journeyIntro}>
            <h2 id="journey-title">
              {t.journeyTitle.map((line) => <span key={line}>{line}</span>)}
            </h2>
            <p>{t.journeyIntro}</p>
          </header>
          {t.chapters.map((chapter, index) => (
            <ChapterPanel key={chapter.key} chapter={chapter} index={index} total={total} progress={smooth} wide={wide} placesLabel={t.journeyPlaces} />
          ))}
        </motion.div>

        {wide && (
          <div className={styles.river} aria-hidden="true">
            <svg viewBox="0 0 1000 40" preserveAspectRatio="none">
              <path className={styles.riverBase} d="M0 20 C 80 4, 160 36, 250 20 S 420 4, 500 20 S 670 36, 750 20 S 920 4, 1000 20" />
              <motion.path className={styles.riverFlow} style={{ pathLength: smooth }} d="M0 20 C 80 4, 160 36, 250 20 S 420 4, 500 20 S 670 36, 750 20 S 920 4, 1000 20" />
            </svg>
            <ol>
              {t.chapters.map((chapter, index) => (
                <li key={chapter.key} data-active={index <= active ? "true" : undefined}>{chapter.title}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
