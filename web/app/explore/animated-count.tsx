"use client";

import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { easeOutExpo } from "../components/tok/motion-presets";

/**
 * A number that counts to its value: from 0 the first time it comes into view, then from
 * whatever it showed before. Purely visual; give screen readers the plain number elsewhere.
 */
export function AnimatedCount({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: "0px 0px 8% 0px" });
  const count = useMotionValue(value);
  const rounded = useTransform(count, (latest) => Math.round(latest));
  const started = useRef(false);

  useEffect(() => {
    if (reduce) {
      count.set(value);
      return;
    }
    if (!inView) return;
    if (!started.current) {
      started.current = true;
      count.set(0);
    }
    const controls = animate(count, value, { duration: 0.9, ease: easeOutExpo });
    return () => controls.stop();
  }, [count, inView, reduce, value]);

  return <motion.span ref={ref} aria-hidden="true">{rounded}</motion.span>;
}
