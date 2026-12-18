"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildExploreHref } from "../../explore/search-params";
import { riverLine } from "../../lib/river-line";
import { easeOutExpo } from "../tok/motion-presets";
import type { HomeText } from "./types";
import styles from "../../home.module.css";

type Chapter = HomeText["chapters"][number];

// The frame keeps its shallow bridge-arch shape; the photo rises into it behind
// an arched edge. The trigger sits on the parent: a fully clipped element never
// reports as visible.
const archReveal = {
  hidden: { clipPath: "circle(0% at 50% 100%)" },
  shown: { clipPath: "circle(150% at 50% 100%)" },
};
const imageSettle = { hidden: { scale: 1.14 }, shown: { scale: 1 } };

// Bends of the river under the journey, left to right (-1 up, 1 down).
const RIVER_BENDS = [0, -0.55, 0.4, -0.85, 0.35, -0.6, 0.75, -0.35, 0.1] as const;
const RIVER_HEIGHT = 44;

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
      <div className={styles.archFrame}>
        <motion.div className={styles.archReveal} variants={archReveal} transition={{ duration: 1.6, ease: easeOutExpo }}>
          <motion.div className={styles.archImage} style={wide ? { x: imageX } : undefined} variants={imageSettle} transition={{ duration: 2, ease: easeOutExpo }}>
            <Image src={chapter.image} alt={chapter.alt} fill sizes="(min-width: 960px) 34vw, 86vw" />
          </motion.div>
        </motion.div>
      </div>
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
 * The river under the journey: a meander drawn in real pixels, a current that
 * keeps flowing along the unvisited stretch, and a light that travels with the
 * scroll past one marker per chapter.
 */
function JourneyRiver({ chapters, progress, active }: { chapters: readonly Chapter[]; progress: MotionValue<number>; active: number }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => setWidth(Math.round(track.getBoundingClientRect().width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  const line = useMemo(() => (width > 0 ? riverLine(width, RIVER_HEIGHT, RIVER_BENDS) : null), [width]);
  const last = Math.max(1, chapters.length - 1);
  const markers = useMemo(() => (line ? chapters.map((_, index) => line.pointAt(index / last)) : []), [line, chapters, last]);
  const headX = useTransform(progress, (value) => (line ? line.pointAt(value)[0] : 0));
  const headY = useTransform(progress, (value) => (line ? line.pointAt(value)[1] : RIVER_HEIGHT / 2));

  return (
    <div className={styles.river} aria-hidden="true">
      <p className={styles.riverCount}>
        <strong>{String(active + 1).padStart(2, "0")}</strong>
        <span>/ {String(chapters.length).padStart(2, "0")}</span>
      </p>
      <div ref={trackRef} className={styles.riverTrack}>
        {line && (
          <svg width={width} height={RIVER_HEIGHT} viewBox={`0 0 ${width} ${RIVER_HEIGHT}`}>
            <path className={styles.riverCurrent} d={line.d} />
            <motion.path className={styles.riverGlow} d={line.d} style={{ pathLength: progress }} />
            <motion.path className={styles.riverFlow} d={line.d} style={{ pathLength: progress }} />
            {markers.map(([x, y], index) => (
              <circle key={chapters[index].key} className={styles.riverNode} cx={x} cy={y} r={index === active ? 5 : 4} data-reached={index <= active ? "true" : undefined} />
            ))}
            <motion.circle className={styles.riverHalo} cx={headX} cy={headY} r={14} />
            <motion.circle className={styles.riverHead} cx={headX} cy={headY} r={5.5} />
          </svg>
        )}
        <ol className={styles.riverLabels}>
          {chapters.map((chapter, index) => (
            <li
              key={chapter.key}
              style={{ left: markers[index]?.[0] ?? `${(index / last) * 100}%` }}
              data-edge={index === 0 ? "start" : index === chapters.length - 1 ? "end" : undefined}
              data-active={index === active ? "true" : undefined}
            >
              {chapter.title}
            </li>
          ))}
        </ol>
      </div>
    </div>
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

        {wide && <JourneyRiver chapters={t.chapters} progress={smooth} active={active} />}
      </div>
    </section>
  );
}
