"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useId } from "react";
import { archPath, GAUGE, surfaceLine, waterPath, waterShare } from "../../lib/bridge-gauge";
import { easeOutExpo } from "../tok/motion-presets";
import styles from "./bridge-gauge.module.css";

type Props = { plannedKm: number | null; totalKm: number; size?: "lg" | "sm" };

/** A humped deck like the old bridges have, and the same opening as `archPath`. */
const STONE = `M0 138C120 104 206 34 300 30C394 34 480 104 600 138L600 ${GAUGE.floor}L530 ${GAUGE.floor}L530 232C530 128 424 70 300 70C176 70 70 128 70 232L70 ${GAUGE.floor}L0 ${GAUGE.floor}Z`;
/** Along the middle of the ring of wedge stones, 18 units wide around the opening. */
const RING = `M61 ${GAUGE.floor}L61 232C61 122 170 61 300 61C430 61 539 122 539 232L539 ${GAUGE.floor}`;
const RING_EDGE = `M52 ${GAUGE.floor}L52 232C52 116 165 52 300 52C435 52 548 116 548 232L548 ${GAUGE.floor}`;
/** An odd number of stones, so one of them is the keystone. */
const STONES = 41;

/** The water rests on its level and moves only when that level changes. */
function useWater(target: number) {
  const reduce = useReducedMotion();
  const share = useMotionValue(target);
  const surge = useMotionValue(0);
  const phase = useMotionValue(0);

  useEffect(() => {
    if (share.get() === target) return;
    if (reduce) {
      share.jump(target);
      surge.jump(0);
      return;
    }
    const moves = [
      animate(share, target, { duration: 1.7, ease: easeOutExpo }),
      animate(surge, [surge.get(), 1, 0], { duration: 2.2, times: [0, 0.22, 1], ease: "easeInOut" }),
      animate(phase, phase.get() + 7, { duration: 2.2, ease: "easeOut" }),
    ];
    return () => moves.forEach((move) => move.stop());
  }, [phase, reduce, share, surge, target]);

  return { share, surge, phase };
}

/**
 * How much of the plan is spent, as water under a bridge: the crown of the arch is the plan. Water over the plan comes
 * over the stones. Without a plan the arch is dashed and dry. Hidden from screen readers: the text beside it says the same.
 */
export function BridgeGauge({ plannedKm, totalKm, size = "lg" }: Props) {
  const ids = useId();
  const { share, surge, phase } = useWater(waterShare(plannedKm, totalKm));
  const wave = () => ({ surge: surge.get(), phase: phase.get() });
  const water = useTransform(() => waterPath(share.get(), wave()));
  const surface = useTransform(() => surfaceLine(share.get(), wave()));
  const depth = useTransform(() => surfaceLine(share.get(), wave(), 14));
  const wet = useTransform(share, [0, 0.01], [0, 1]);
  const over = useTransform(share, [1, 1.04], [0, 1]);

  return (
    <svg className={styles.gauge} viewBox={`0 0 ${GAUGE.width} ${GAUGE.height}`} data-size={size} data-plan={plannedKm === null ? undefined : ""} aria-hidden="true">
      <defs>
        <clipPath id={`${ids}-opening`}><path d={archPath()} /></clipPath>
        <linearGradient id={`${ids}-water`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={GAUGE.crown} y2={GAUGE.floor}>
          <stop className={styles.shallow} offset="0" />
          <stop className={styles.deep} offset="1" />
        </linearGradient>
      </defs>
      <path className={styles.stone} d={STONE} />
      <path className={styles.joints} d={RING} pathLength={STONES} />
      <path className={styles.edge} d={RING_EDGE} />
      <g clipPath={`url(#${ids}-opening)`}>
        <motion.g style={{ opacity: wet }}>
          {/* Inline, because the stylesheet clears the fill of every path. */}
          <motion.path d={water} style={{ fill: `url(#${ids}-water)` }} />
          <motion.path className={styles.depth} d={depth} />
          <motion.path className={styles.surface} d={surface} />
        </motion.g>
      </g>
      <path className={styles.arch} d={archPath()} />
      <motion.g style={{ opacity: over }}>
        <motion.path className={styles.flood} d={water} />
        <motion.path className={styles.surface} d={surface} />
      </motion.g>
      <path className={styles.bed} d={`M0 ${GAUGE.floor}H${GAUGE.width}`} />
    </svg>
  );
}
