"use client";

import Link from "next/link";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { springSnappy } from "../components/tok/motion-presets";
import type { DestinationSearchItem } from "../lib/api";
import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_RIVERS, BIH_SIZE } from "../lib/bih-geo";
import { kilometresToUnits, type MapPoint, projectToBih } from "../lib/bih-projection";
import { formatDestinationType, text } from "../lib/i18n";
import { useExplore } from "./explore-context";
import styles from "./atlas-map.module.css";

const PAD = 48;
const VIEW = { x: -PAD, y: -PAD, width: BIH_SIZE.width + PAD * 2, height: BIH_SIZE.height + PAD * 2 };
const SCALE_KM = 50;
// Label nudges (shape units) where a river name would sit on a pin, as on the home page map.
const riverLabelShift: Record<string, MapPoint> = { Vrbas: [-44, -74], Drina: [-6, 40] };
const SEA_AT: MapPoint = [478, 846];

const share = ([x, y]: MapPoint) => ({ x: ((x - VIEW.x) / VIEW.width) * 100, y: ((y - VIEW.y) / VIEW.height) * 100 });
const toPercent = (point: MapPoint): CSSProperties => {
  const { x, y } = share(point);
  return { left: `${x}%`, top: `${y}%` };
};

type Pin = { item: DestinationSearchItem; index: number; point: MapPoint };

/**
 * The atlas beside the results: the country drawn from the same Natural Earth outline as the
 * home page, with a pin for every result that has coordinates inside it. Decorative for screen
 * readers, since the list carries the same places.
 */
export function AtlasMap({ items }: { items: DestinationSearchItem[] }) {
  const language = useLanguage();
  const { activeId, setActiveId } = useExplore();
  const labels = text[language].explore;
  const reduce = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const inView = useInView(panelRef, { once: true, amount: 0.3 });
  const drawn = Boolean(reduce) || inView;
  const [settled, setSettled] = useState(false);

  // The first pins wait for the border to draw; later result sets drop in straight away.
  useEffect(() => {
    if (!drawn) return;
    const timer = window.setTimeout(() => setSettled(true), 1800);
    return () => window.clearTimeout(timer);
  }, [drawn]);

  const pins: Pin[] = items.flatMap((item, index) => {
    const point = projectToBih(BIH_PROJECTION, BIH_SIZE, item.latitude, item.longitude);
    return point ? [{ item, index, point }] : [];
  });
  const scaleWidth = (kilometresToUnits(BIH_PROJECTION, SCALE_KM) / VIEW.width) * 100;

  return (
    <div ref={panelRef} className={styles.atlas} aria-hidden="true">
      <div className={styles.stage}>
        <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="atlas-land" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0" stopColor="#1c332d" />
              <stop offset="1" stopColor="#10211d" />
            </linearGradient>
          </defs>
          <motion.path
            d={BIH_OUTLINE_PATH}
            className={styles.land}
            initial={reduce ? false : { fillOpacity: 0 }}
            animate={{ fillOpacity: drawn ? 1 : 0 }}
            transition={{ duration: 1.4, delay: 0.5 }}
          />
          <motion.path
            d={BIH_OUTLINE_PATH}
            className={styles.border}
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: drawn ? 1 : 0 }}
            transition={{ duration: 2, ease: [0.65, 0, 0.35, 1] }}
          />
          {BIH_RIVERS.map((river, index) => (
            <motion.path
              key={river.name}
              d={river.d}
              className={styles.river}
              initial={reduce ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: drawn ? 1 : 0, opacity: drawn ? 1 : 0 }}
              transition={{ duration: 2.4, delay: 0.6 + index * 0.15, ease: [0.33, 1, 0.68, 1] }}
            />
          ))}
        </svg>

        {BIH_RIVERS.map((river, index) => {
          const shift = riverLabelShift[river.name] ?? [0, 0];
          return (
            <motion.span
              key={river.name}
              className={styles.water}
              style={toPercent([river.label[0] + shift[0], river.label[1] + shift[1]])}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: drawn ? 1 : 0 }}
              transition={{ duration: 1, delay: 1.6 + index * 0.12 }}
            >
              {river.name}
            </motion.span>
          );
        })}
        <motion.span
          className={`${styles.water} ${styles.sea}`}
          style={toPercent(SEA_AT)}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: drawn ? 1 : 0 }}
          transition={{ duration: 1, delay: 2 }}
        >
          {text[language].home.heroBorders.sea}
        </motion.span>

        <AnimatePresence>
          {drawn && pins.map(({ item, index, point }, order) => {
            const active = item.id === activeId;
            const { x } = share(point);
            return (
              <motion.span
                key={item.id}
                className={styles.pin}
                style={toPercent(point)}
                data-source={item.source === "manual" ? "curated" : "imported"}
                data-active={active || undefined}
                data-dim={(activeId !== null && !active) || undefined}
                data-flip={x > 68 || undefined}
                initial={reduce ? false : { scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={reduce ? { duration: 0 } : { ...springSnappy, delay: settled ? order * 0.04 : 0.9 + order * 0.05 }}
              >
                <Link
                  href={`/destinations/${item.slug}`}
                  tabIndex={-1}
                  className={styles.pinHit}
                  onPointerEnter={() => setActiveId(item.id)}
                  onPointerLeave={() => setActiveId(null)}
                >
                  <span className={styles.pinDot} />
                </Link>
                <span className={styles.pinLabel}>
                  <span className={styles.pinNumber}>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{item.name}</strong>
                  <small>{formatDestinationType(item.type, language)}</small>
                </span>
              </motion.span>
            );
          })}
        </AnimatePresence>

        <span className={styles.north}>
          <svg width="10" height="14" viewBox="0 0 10 14" fill="none">
            <path d="M5 13V1.5M1 5.5l4-4 4 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {labels.map.north}
        </span>
        <span className={styles.scale} style={{ width: `${scaleWidth}%` }}>
          <i />
          <span>{labels.map.scale}</span>
        </span>
      </div>

      <p className={styles.legend}>
        <span data-source="curated">{labels.map.legendCurated}</span>
        <span data-source="imported">{labels.map.legendImported}</span>
        {pins.length < items.length && <span className={styles.legendCount}>{labels.map.onMap(pins.length, items.length)}</span>}
      </p>
    </div>
  );
}
