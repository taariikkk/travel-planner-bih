"use client";

import {
  AnimatePresence,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { BIH_OUTLINE_PATH, BIH_PINS, BIH_RIVERS, BIH_SIZE } from "../../lib/bih-geo";
import { MagneticLink } from "../tok/magnetic-link";
import { easeOutExpo } from "../tok/motion-presets";
import type { HomeText } from "./types";
import styles from "../../home.module.css";

type Point = readonly [number, number];
type Stop = { name: string; note: string; at: Point };

const PAD = 48;
const VIEW = { x: -PAD, y: -PAD, width: BIH_SIZE.width + PAD * 2, height: BIH_SIZE.height + PAD * 2 };
const toPercent = ([x, y]: Point): CSSProperties => ({
  left: `${((x - VIEW.x) / VIEW.width) * 100}%`,
  top: `${((y - VIEW.y) / VIEW.height) * 100}%`,
});
// Label nudges (shape units) where a river name would sit on a pin.
const riverLabelShift: Record<string, Point> = { Vrbas: [-44, -74], Drina: [-6, 40] };

/** A gently bowed leg between two stops, alternating sides like a hand-drawn route. */
function legPath(a: Point, b: Point, bend: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const cx = (a[0] + b[0]) / 2 - dy * bend;
  const cy = (a[1] + b[1]) / 2 + dx * bend;
  return `M${a[0]} ${a[1]}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0]} ${b[1]}`;
}

function Leg({ d, index, travel, onPath }: { d: string; index: number; travel: MotionValue<number>; onPath: (path: SVGPathElement | null) => void }) {
  const pathLength = useTransform(travel, (value) => Math.min(1, Math.max(0, value - index)));
  const opacity = useTransform(pathLength, (value) => (value > 0.002 ? 1 : 0));
  return <motion.path ref={onPath} d={d} className={styles.routeLeg} style={{ pathLength, opacity }} />;
}

/**
 * A pinned map of Bosnia and Herzegovina: rivers draw themselves first, then
 * scrolling walks a sample week from Banja Luka to Trebinje, stop by stop.
 */
export function BihRoute({ t }: { t: HomeText }) {
  const sectionRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const legRefs = useRef<(SVGPathElement | null)[]>([]);
  const reduce = useReducedMotion();
  const mapInView = useInView(mapRef, { once: true, amount: 0.35 });
  const drawn = reduce || mapInView;

  const stops = useMemo<Stop[]>(
    () => t.route.stops.flatMap(([name, note]) => (BIH_PINS[name] ? [{ name, note, at: BIH_PINS[name] }] : [])),
    [t.route.stops],
  );
  const legs = useMemo(() => stops.slice(1).map((stop, index) => legPath(stops[index].at, stop.at, index % 2 ? 0.14 : -0.14)), [stops]);
  const last = stops.length - 1;

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  // Each stop holds for a moment so the visitor can read it before the route moves on.
  const [keys, values] = useMemo(() => {
    const start = 0.08;
    const span = (0.94 - start) / Math.max(1, last);
    const hold = span * 0.28;
    const k: number[] = [];
    const v: number[] = [];
    for (let index = 0; index <= last; index++) {
      const centre = start + index * span;
      k.push(centre - hold, centre + hold);
      v.push(index, index);
    }
    return [k, v];
  }, [last]);
  const scrolled = useTransform(scrollYProgress, keys, values);
  // Reduced motion shows the whole route at once.
  const complete = useMotionValue(last);
  const travel = reduce ? complete : scrolled;
  const [active, setActive] = useState(0);
  const dotX = useMotionValue(stops[0]?.at[0] ?? 0);
  const dotY = useMotionValue(stops[0]?.at[1] ?? 0);

  useMotionValueEvent(travel, "change", (value) => {
    setActive(Math.min(last, Math.max(0, Math.round(value))));
    const index = Math.min(legs.length - 1, Math.max(0, Math.floor(value)));
    const path = legRefs.current[index];
    if (!path) return;
    const point = path.getPointAtLength(Math.min(1, Math.max(0, value - index)) * path.getTotalLength());
    dotX.set(point.x);
    dotY.set(point.y);
  });

  const current = reduce ? last : active;
  const stop = stops[current];

  return (
    <section
      ref={sectionRef}
      className={`${styles.route} ${reduce ? "" : styles.routePinned}`}
      style={reduce ? undefined : { height: `calc(${stops.length} * 44svh + 100svh)` }}
      aria-labelledby="route-title"
    >
      <div className={styles.routeStage}>
        <div className={styles.routeCopy}>
          <p className={styles.eyebrow}>{t.route.eyebrow}</p>
          <h2 id="route-title">{t.route.title.map((line) => <span key={line}>{line}</span>)}</h2>
          <p className={styles.routeIntro}>{t.route.intro}</p>

          <ol className={styles.visuallyHidden}>
            {stops.map((item, index) => <li key={item.name}>{`${t.route.day} ${index + 1}: ${item.name}. ${item.note}`}</li>)}
          </ol>

          {!reduce && stop && (
            <div className={styles.routeCard} aria-hidden="true">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={stop.name}
                  initial={{ y: "60%", opacity: 0 }}
                  animate={{ y: "0%", opacity: 1 }}
                  exit={{ y: "-60%", opacity: 0 }}
                  transition={{ duration: 0.7, ease: easeOutExpo }}
                >
                  <span className={styles.routeDay}>{t.route.day} {current + 1}</span>
                  <strong>{stop.name}</strong>
                  <p>{stop.note}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          )}

          <ol className={styles.routeTicks} aria-hidden="true">
            {stops.map((item, index) => (
              <li key={item.name} data-reached={index <= current ? "true" : undefined} />
            ))}
          </ol>

          <div className={styles.actions}>
            <MagneticLink href="/register" variant="ghost">{t.route.cta}</MagneticLink>
          </div>
        </div>

        <div ref={mapRef} className={styles.routeMap} style={{ aspectRatio: `${VIEW.width} / ${VIEW.height}` }} aria-hidden="true">
          <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="route-land" x1="0" y1="0" x2="0.4" y2="1">
                <stop offset="0" stopColor="#1c332d" />
                <stop offset="1" stopColor="#10211d" />
              </linearGradient>
              <radialGradient id="route-glow">
                <stop offset="0" stopColor="#5dc1ac" stopOpacity="0.55" />
                <stop offset="1" stopColor="#5dc1ac" stopOpacity="0" />
              </radialGradient>
            </defs>
            <motion.path
              d={BIH_OUTLINE_PATH}
              className={styles.routeLand}
              initial={false}
              animate={{ fillOpacity: drawn ? 1 : 0 }}
              transition={{ duration: 1.6, delay: 0.6 }}
            />
            <motion.path
              d={BIH_OUTLINE_PATH}
              className={styles.routeBorder}
              initial={false}
              animate={{ pathLength: drawn ? 1 : 0 }}
              transition={{ duration: 2.2, ease: [0.65, 0, 0.35, 1] }}
            />
            {BIH_RIVERS.map((river, index) => (
              <motion.path
                key={river.name}
                d={river.d}
                className={styles.routeRiver}
                initial={false}
                animate={{ pathLength: drawn ? 1 : 0, opacity: drawn ? 1 : 0 }}
                transition={{ duration: 1.8, delay: 0.7 + index * 0.18, ease: [0.33, 1, 0.68, 1] }}
              />
            ))}
            {legs.map((d, index) => (
              <Leg key={d} d={d} index={index} travel={travel} onPath={(path) => { legRefs.current[index] = path; }} />
            ))}
            {stops.map((item, index) => (
              <circle
                key={item.name}
                cx={item.at[0]}
                cy={item.at[1]}
                r={index === current ? 11 : 8}
                className={styles.routeStop}
                data-reached={index <= current ? "true" : undefined}
              />
            ))}
            {!reduce && (
              <g>
                <motion.circle cx={dotX} cy={dotY} r={46} fill="url(#route-glow)" className={styles.routePulse} />
                <motion.circle cx={dotX} cy={dotY} r={12} className={styles.routeTraveler} />
              </g>
            )}
          </svg>

          {BIH_RIVERS.map((river, index) => {
            const shift = riverLabelShift[river.name] ?? [0, 0];
            return (
              <motion.span
                key={river.name}
                className={styles.routeRiverLabel}
                style={toPercent([river.label[0] + shift[0], river.label[1] + shift[1]])}
                initial={false}
                animate={{ opacity: drawn ? 1 : 0 }}
                transition={{ duration: 1, delay: 1.6 + index * 0.12 }}
              >
                {river.name}
              </motion.span>
            );
          })}
          {stops.map((item, index) => (
            <span
              key={item.name}
              className={styles.routeLabel}
              style={toPercent(item.at)}
              data-reached={index <= current ? "true" : undefined}
              data-active={index === current ? "true" : undefined}
            >
              {item.name}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
