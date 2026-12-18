"use client";

import Image from "next/image";
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { easeOutExpo } from "../tok/motion-presets";
import type { HomeText } from "./types";
import styles from "../../home.module.css";

type Preview = HomeText["preview"];

const panel = {
  initial: { opacity: 0, y: 28, filter: "blur(6px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -20, filter: "blur(6px)" },
};

function InterestsPreview({ p }: { p: Preview }) {
  return (
    <div className={styles.previewBody}>
      <h4>{p.interestsTitle}</h4>
      <ul className={styles.previewChips}>
        {p.interests.map((interest, index) => {
          const selected = (p.selected as readonly number[]).includes(index);
          return (
            <motion.li
              key={interest}
              data-selected={selected ? "true" : undefined}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.08 * index, duration: 0.5, ease: easeOutExpo }}
            >
              {selected && (
                <motion.svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <motion.path d="m5 12 5 5 9-10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.5 + 0.12 * index, duration: 0.4 }} />
                </motion.svg>
              )}
              {interest}
            </motion.li>
          );
        })}
      </ul>
      <ul className={styles.previewMeta}>
        {p.meta.map((item, index) => (
          <motion.li key={item} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 + index * 0.1 }}>{item}</motion.li>
        ))}
      </ul>
    </div>
  );
}

function RecommendationPreview({ p }: { p: Preview }) {
  return (
    <div className={styles.previewBody}>
      <div className={styles.previewPhoto}>
        <motion.div initial={{ scale: 1.2 }} animate={{ scale: 1 }} transition={{ duration: 1.4, ease: easeOutExpo }}>
          <Image src="/mostar-mujo-hasanovic.jpg" alt="" fill sizes="440px" />
        </motion.div>
      </div>
      <div className={styles.previewHeading}>
        <h4>{p.recommendationName}</h4>
        <span>{p.recommendationRegion}</span>
      </div>
      <p className={styles.previewWhy}><strong>{p.why}</strong>{p.reason}</p>
      <div className={styles.previewMatch}>
        <span>{p.match}</span>
        <div><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 0.92 }} transition={{ delay: 0.3, duration: 1.2, ease: easeOutExpo }} /></div>
        <span>92%</span>
      </div>
    </div>
  );
}

function ItineraryPreview({ p }: { p: Preview }) {
  return (
    <div className={styles.previewBody}>
      <h4>{p.itineraryTitle}</h4>
      <ol className={styles.previewDays}>
        <motion.span className={styles.previewRoute} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 1.2, ease: easeOutExpo, delay: 0.2 }} aria-hidden="true" />
        {p.days.map(([day, place, note], index) => (
          <motion.li key={day} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + index * 0.18, duration: 0.7, ease: easeOutExpo }}>
            <span>{day}</span>
            <strong>{place}</strong>
            <small>{note}</small>
          </motion.li>
        ))}
      </ol>
      <div className={styles.previewBudget}><span>{p.budget}</span><strong>{p.budgetValue}</strong></div>
    </div>
  );
}

function StepPreview({ step, p }: { step: number; p: Preview }) {
  if (step === 0) return <InterestsPreview p={p} />;
  if (step === 1) return <RecommendationPreview p={p} />;
  return <ItineraryPreview p={p} />;
}

function Step({ index, title, description, onActive }: { index: number; title: string; description: string; onActive: (index: number) => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const inView = useInView(ref, { margin: "-30% 0px -60% 0px" });
  useEffect(() => {
    if (inView) onActive(index);
  }, [inView, index, onActive]);
  return (
    <li ref={ref} className={styles.step} data-active={inView ? "true" : undefined}>
      <span className={styles.stepNumber}>{String(index + 1).padStart(2, "0")}</span>
      <h3>{title}</h3>
      <p>{description}</p>
    </li>
  );
}

/** Three steps on the right; a live preview of the product on the left reacts to the active step. */
export function HowItWorks({ t }: { t: HomeText }) {
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 0.6", "end 0.6"] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });

  return (
    <section className={styles.how} id="kako-funkcionise" aria-labelledby="how-title">
      <div className={styles.howSticky}>
        <h2 id="how-title">{t.howTitle.map((line) => <span key={line}>{line}</span>)}</h2>
        <p className={styles.howIntro}>{t.howIntro}</p>
        <div className={styles.previewCard} aria-hidden="true">
          <div className={styles.previewTop}>
            <span>{t.preview.label}</span>
            <span className={styles.previewDots}>{t.steps.map((step, index) => <i key={step[0]} data-active={index === active ? "true" : undefined} />)}</span>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={active} variants={reduce ? undefined : panel} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.5, ease: easeOutExpo }}>
              <StepPreview step={active} p={t.preview} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <ol ref={listRef} className={styles.steps}>
        <motion.span className={styles.stepsProgress} style={reduce ? undefined : { scaleY: progress }} aria-hidden="true" />
        {t.steps.map(([title, description], index) => (
          <Step key={title} index={index} title={title} description={description} onActive={setActive} />
        ))}
      </ol>
    </section>
  );
}
