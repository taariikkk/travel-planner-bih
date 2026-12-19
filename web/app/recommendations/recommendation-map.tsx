"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { CSSProperties } from "react";
import { useLanguage } from "../components/language-provider";
import { springSnappy } from "../components/tok/motion-presets";
import atlas from "../explore/atlas-map.module.css";
import type { Recommendation } from "../lib/api";
import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_RIVERS, BIH_SIZE } from "../lib/bih-geo";
import { type MapPoint, projectToBih } from "../lib/bih-projection";
import { formatLocation, text } from "../lib/i18n";
import { mapPins } from "../lib/recommendation-flow";
import styles from "./recommendations.module.css";

const PAD = 48;
const VIEW = { x: -PAD, y: -PAD, width: BIH_SIZE.width + PAD * 2, height: BIH_SIZE.height + PAD * 2 };
// Label nudges (outline units) where a river name would sit on a pin, as on the other maps.
const riverLabelShift: Record<string, MapPoint> = { Vrbas: [-44, -74], Drina: [-6, 40] };
const SEA_AT: MapPoint = [478, 846];
const draw = [0.65, 0, 0.35, 1] as const;

const share = ([x, y]: MapPoint) => ({ x: ((x - VIEW.x) / VIEW.width) * 100, y: ((y - VIEW.y) / VIEW.height) * 100 });
const toPercent = (point: MapPoint): CSSProperties => {
  const { x, y } = share(point);
  return { left: `${x}%`, top: `${y}%` };
};
const project = (latitude: number | null, longitude: number | null) => projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude);

type Props = {
  searching: boolean;
  results: readonly Recommendation[];
  activeId: string | null;
  onActive: (id: string | null) => void;
  onPick: (id: string) => void;
};

/**
 * While the recommendations are found the border of BiH draws itself over and over; when they
 * arrive it settles and a numbered pin drops on each place. Decorative for screen readers, since
 * the cards carry the same places in the same order.
 */
export function RecommendationMap({ searching, results, activeId, onActive, onPick }: Props) {
  const language = useLanguage();
  const reduce = useReducedMotion();
  const byId = new Map(results.map((result) => [result.id, result]));
  const pins = searching ? [] : mapPins(results, project);

  return (
    <div className={`${atlas.atlas} ${styles.map}`} data-searching={searching || undefined} aria-hidden="true">
      <div className={atlas.stage}>
        <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="recommendation-land" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0" stopColor="#1c332d" />
              <stop offset="1" stopColor="#10211d" />
            </linearGradient>
          </defs>
          <motion.path
            d={BIH_OUTLINE_PATH}
            fill="url(#recommendation-land)"
            initial={reduce ? false : { fillOpacity: 0 }}
            animate={{ fillOpacity: searching ? 0.35 : 1 }}
            transition={{ duration: 1.2 }}
          />
          {/* Searching: the border draws and fades in a loop. Found: it settles drawn. */}
          <motion.path
            key={searching ? "searching" : "settled"}
            d={BIH_OUTLINE_PATH}
            className={atlas.border}
            initial={reduce ? false : { pathLength: 0, opacity: 1 }}
            animate={searching && !reduce
              ? { pathLength: [0, 1, 1], opacity: [1, 1, 0.2] }
              : { pathLength: 1, opacity: 1 }}
            transition={searching && !reduce
              ? { duration: 2.4, times: [0, 0.75, 1], ease: draw, repeat: Infinity }
              : { duration: 1.1, ease: draw }}
          />
          {BIH_RIVERS.map((river, index) => (
            <motion.path
              key={river.name}
              d={river.d}
              className={atlas.river}
              initial={reduce ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: searching ? 0 : 1, opacity: searching ? 0 : 1 }}
              transition={{ duration: 1.8, delay: searching ? 0 : 0.2 + index * 0.12, ease: [0.33, 1, 0.68, 1] }}
            />
          ))}
        </svg>

        {BIH_RIVERS.map((river, index) => {
          const shift = riverLabelShift[river.name] ?? [0, 0];
          return (
            <motion.span
              key={river.name}
              className={atlas.water}
              style={toPercent([river.label[0] + shift[0], river.label[1] + shift[1]])}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: searching ? 0 : 1 }}
              transition={{ duration: 0.8, delay: searching ? 0 : 1 + index * 0.1 }}
            >
              {river.name}
            </motion.span>
          );
        })}
        <motion.span
          className={`${atlas.water} ${atlas.sea}`}
          style={toPercent(SEA_AT)}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: searching ? 0 : 1 }}
          transition={{ duration: 0.8, delay: searching ? 0 : 1.4 }}
        >
          {text[language].home.heroBorders.sea}
        </motion.span>

        <AnimatePresence>
          {pins.map(({ id, rank, point }, order) => {
            const result = byId.get(id);
            if (!result) return null;
            const active = id === activeId;
            return (
              <motion.span
                key={id}
                className={styles.pin}
                style={toPercent(point)}
                data-active={active || undefined}
                data-dim={(activeId !== null && !active) || undefined}
                data-flip={share(point).x > 66 || undefined}
                initial={reduce ? false : { y: -36, opacity: 0, scale: 0.6 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={reduce ? { duration: 0 } : { ...springSnappy, delay: 0.35 + order * 0.14 }}
              >
                <span
                  className={styles.pinHit}
                  onPointerEnter={() => onActive(id)}
                  onPointerLeave={() => onActive(null)}
                  onClick={() => onPick(id)}
                >
                  <span className={styles.pinBody}>{rank}</span>
                </span>
                <span className={styles.pinLabel}>
                  <strong>{result.name}</strong>
                  <small>{formatLocation(result.region, language)}</small>
                </span>
              </motion.span>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
