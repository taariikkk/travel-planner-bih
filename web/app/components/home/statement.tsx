"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import styles from "../../home.module.css";

function Word({ word, progress, range }: { word: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  const y = useTransform(progress, range, [6, 0]);
  return <motion.span className={styles.word} style={{ opacity, y }}>{word}</motion.span>;
}

/** A sentence that lights up word by word as it scrolls through the viewport. */
export function Statement({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = text.split(" ");

  return (
    <section className={styles.statementSection}>
      <p ref={ref} className={styles.statement}>
        {reduce
          ? text
          : words.map((word, index) => {
              const start = index / words.length;
              return <Word key={`${word}-${index}`} word={word} progress={scrollYProgress} range={[start, start + 1 / words.length]} />;
            })}
      </p>
    </section>
  );
}
