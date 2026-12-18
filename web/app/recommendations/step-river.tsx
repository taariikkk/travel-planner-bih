"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { easeOutExpo, springSnappy } from "../components/tok/motion-presets";
import { riverLine } from "../lib/river-line";
import styles from "./recommendations.module.css";

const HEIGHT = 44;
const BENDS = [0.15, -0.7, 0.55, -0.35, 0.6, -0.2];
/** Room at both ends so the first and last stop are not cut by the edge. */
const INSET = 14;

type Props = {
  names: readonly string[];
  step: number;
  label: string;
  onSelect: (index: number) => void;
};

/**
 * Progress as a stretch of river with a stop for each step. The water fills up to the current
 * step, the same way the home page's journey river follows the day. Every stop can be revisited.
 */
export function StepRiver({ names, step, label, onSelect }: Props) {
  const reduce = useReducedMotion();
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

  const line = useMemo(() => (width > INSET * 2 ? riverLine(width - INSET * 2, HEIGHT, BENDS, HEIGHT * 0.3) : null), [width]);
  const last = Math.max(1, names.length - 1);
  const stops = useMemo(() => (line ? names.map((_, index) => line.pointAt(index / last)) : []), [line, names, last]);

  return (
    <nav className={styles.river} aria-label={label}>
      <div ref={trackRef} className={styles.riverTrack}>
        {line && (
          <svg width={width} height={HEIGHT} viewBox={`${-INSET} 0 ${width} ${HEIGHT}`} aria-hidden="true">
            <path d={line.d} className={styles.riverBed} />
            <motion.path
              d={line.d}
              className={styles.riverWater}
              initial={false}
              animate={{ pathLength: step / last }}
              transition={reduce ? { duration: 0 } : { duration: 0.9, ease: easeOutExpo }}
            />
          </svg>
        )}
        <ol className={styles.riverStops}>
          {stops.map(([x, y], index) => {
            const state = index < step ? "done" : index === step ? "current" : "next";
            return (
              <li key={names[index]} style={{ left: x + INSET, top: y }}>
                <button
                  type="button"
                  className={styles.riverStop}
                  data-state={state}
                  aria-current={index === step ? "step" : undefined}
                  onClick={() => onSelect(index)}
                >
                  <span className={styles.riverDot} aria-hidden="true">
                    {index === step && (
                      <motion.span layoutId="river-current" className={styles.riverHalo} transition={reduce ? { duration: 0 } : springSnappy} />
                    )}
                  </span>
                  <span className={styles.riverName}>
                    <span className={styles.riverIndex} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    {names[index]}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
