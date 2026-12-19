"use client";

import { motion } from "motion/react";
import { type CSSProperties, type ReactNode, useId } from "react";
import { easeOutExpo } from "../../components/tok/motion-presets";
import { BIH_OUTLINE_PATH, BIH_PINS, BIH_RIVERS, BIH_SIZE } from "../../lib/bih-geo";
import type { MapPoint } from "../../lib/bih-projection";
import { visibleWaterLabels } from "./arrival-geometry";
import type { ArrivalFacts } from "./destination-statistics";
import styles from "./arrival.module.css";

const SARAJEVO = BIH_PINS["Sarajevo"];
const SEA_AT: MapPoint = [478, 846];
/** Water names closer than this to the destination (outline units) would sit under the lens. */
const WATER_LABEL_CLEARANCE = 90;

const at = ([x, y]: readonly [number, number]): CSSProperties => ({
  left: `${(x / BIH_SIZE.width) * 100}%`,
  top: `${(y / BIH_SIZE.height) * 100}%`,
});

type Props = {
  /** The destination in outline units; null draws the plate without a pin. */
  point: MapPoint | null;
  name: string;
  location: string;
  facts: ArrivalFacts;
  factsLabel: string;
  seaLabel: string;
  showSarajevoLine: boolean;
  revealed: boolean;
  side: "left" | "right";
  /** A small copy of the photo inside the lens, shown only where the scroll sequence is replaced by a still plate. */
  lensPhoto?: ReactNode;
  pulse?: boolean;
  compact: boolean;
  style?: CSSProperties;
  className?: string;
};

/** The BiH outline with its rivers, the destination's lens and the facts around it. */
export function ArrivalPlate({
  point, name, location, facts, factsLabel, seaLabel, showSarajevoLine, revealed, side, lensPhoto, pulse, compact, style, className,
}: Props) {
  const maskId = `${useId().replace(/:/g, "")}-route`;
  const waters = point ? visibleWaterLabels(BIH_RIVERS, point, WATER_LABEL_CLEARANCE) : BIH_RIVERS;
  const seaVisible = !point || Math.hypot(SEA_AT[0] - point[0], SEA_AT[1] - point[1]) >= WATER_LABEL_CLEARANCE;
  const line = point && showSarajevoLine ? { from: point, to: SARAJEVO } : null;
  const middle: MapPoint | null = line ? [(line.from[0] + line.to[0]) / 2, (line.from[1] + line.to[1]) / 2] : null;
  const callouts = [facts.elevation, facts.population].filter((fact): fact is string => Boolean(fact));
  const appear = (index: number) => ({
    initial: false as const,
    animate: revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 },
    transition: { duration: 0.6, delay: revealed ? 0.35 + index * 0.08 : 0, ease: easeOutExpo },
  });

  return (
    <div className={`${styles.plate} ${className ?? ""}`} style={style} data-revealed={revealed || undefined} data-compact={compact || undefined}>
      <svg className={styles.plateMap} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
        <path d={BIH_OUTLINE_PATH} className={styles.land} />
        {BIH_RIVERS.map((river) => <path key={river.name} d={river.d} className={styles.river} />)}
        {line && (
          <>
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={BIH_SIZE.width} height={BIH_SIZE.height}>
                <motion.path
                  d={`M${line.from[0]} ${line.from[1]}L${line.to[0]} ${line.to[1]}`}
                  stroke="#fff" strokeWidth="12" fill="none"
                  initial={false}
                  animate={{ pathLength: revealed ? 1 : 0 }}
                  transition={{ duration: revealed ? 0.9 : 0.2, delay: revealed ? 0.15 : 0, ease: easeOutExpo }}
                />
              </mask>
            </defs>
            <path
              d={`M${line.from[0]} ${line.from[1]}L${line.to[0]} ${line.to[1]}`}
              className={styles.route}
              mask={`url(#${maskId})`}
            />
            <circle cx={SARAJEVO[0]} cy={SARAJEVO[1]} r="5" className={styles.sarajevoDot} />
          </>
        )}
      </svg>

      <div aria-hidden="true">
        {waters.map((river) => <span key={river.name} className={styles.water} style={at(river.label)}>{river.name}</span>)}
        {seaVisible && <span className={`${styles.water} ${styles.sea}`} style={at(SEA_AT)}>{seaLabel}</span>}
        {line && <span className={styles.sarajevoLabel} style={at(SARAJEVO)}>Sarajevo</span>}
      </div>

      {line && middle && facts.distance && (
        <motion.p className={styles.distance} style={at(middle)} {...appear(2)}>{facts.distance}</motion.p>
      )}

      {point && (
        <div className={styles.pin} style={at(point)} data-pulse={pulse || undefined}>
          <span className={styles.lensPhoto}>{lensPhoto}</span>
          <motion.span
            className={styles.lensRing}
            aria-hidden="true"
            initial={false}
            animate={revealed ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.86 }}
            transition={{ duration: 0.7, ease: easeOutExpo }}
          />
          <span className={styles.pinDot} aria-hidden="true" />
        </div>
      )}

      {point && callouts.length > 0 && (
        // On a phone the facts sit in a row under the plate instead of beside the lens.
        <ul className={styles.callouts} data-side={compact ? undefined : side} style={compact ? undefined : at(point)} aria-label={factsLabel}>
          {callouts.map((fact, index) => <motion.li key={fact} {...appear(index)}>{fact}</motion.li>)}
        </ul>
      )}

      <motion.p
        className={styles.caption}
        aria-hidden="true"
        initial={false}
        animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
        transition={{ duration: 0.8, delay: revealed ? 0.2 : 0, ease: easeOutExpo }}
      >
        <em>{name}</em>
        <span>{location}</span>
      </motion.p>
    </div>
  );
}
