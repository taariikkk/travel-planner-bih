"use client";

import { animate, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import type { AuthMode } from "../lib/auth-form";
import { easeInOutQuart, easeOutExpo } from "../components/tok/motion-presets";

/** Seconds the river takes from one side to the other. The form it leaves stays put until it is covered. */
export const CROSSING = 1.2;

/**
 * Everything that moves the river. It rests until something happens: the page opens, the form changes, a field gets
 * the focus or a letter, or an attempt fails. With reduced motion it only stands on the right side.
 */
export function useRiver(mode: AuthMode) {
  const reduce = useReducedMotion();
  const side = mode === "register" ? 1 : 0;
  const shownSide = useRef(side);
  /** 0 on the left (login), 1 on the right (register). */
  const cross = useMotionValue<number>(side);
  /** How far it is from its place when the page opens: -1 past the left edge, 1 past the right one. */
  const away = useMotionValue<number>(reduce ? 0 : side === 1 ? 1 : -1);
  const surge = useMotionValue(0);
  const phase = useMotionValue(0);
  const ripple = useMotionValue(0);
  const leanTarget = useMotionValue(0);
  const lean = useSpring(leanTarget, { stiffness: 130, damping: 13, mass: 0.7 });
  const leanAt = useMotionValue(0);

  function run(strength: number, duration: number) {
    if (reduce) return;
    animate(surge, [surge.get(), strength, 0], { duration, times: [0, 0.35, 1], ease: "easeInOut" });
    animate(phase, phase.get() + 5 * strength, { duration, ease: "easeOut" });
  }

  useEffect(() => {
    if (away.get() === 0) return;
    animate(away, 0, { duration: 1.4, ease: easeOutExpo });
    run(1, 1.9);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the river arrives once, when the page opens.
  }, []);

  useEffect(() => {
    if (shownSide.current === side) return;
    shownSide.current = side;
    leanTarget.set(0);
    if (reduce) {
      cross.jump(side);
      return;
    }
    animate(cross, side, { duration: CROSSING, ease: easeInOutQuart });
    run(1, CROSSING + 0.7);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of side moves the river.
  }, [side]);

  return {
    cross, away, surge, phase, ripple, lean, leanAt,
    /** Leans toward a point along the bank: glides between fields, but starts right beside the first one. */
    leanTo(along: number) {
      if (reduce) return;
      if (leanTarget.get() === 0) leanAt.jump(along);
      else animate(leanAt, along, { type: "spring", stiffness: 170, damping: 22 });
      leanTarget.set(1);
    },
    rest() {
      leanTarget.set(0);
    },
    /** One letter: a small push where the river already leans. */
    drop() {
      if (reduce || leanTarget.get() === 0) return;
      animate(ripple, [0.32, 0], { duration: 0.6, ease: "easeOut" });
    },
    /** One wave along the bank, when an attempt fails. */
    wave() {
      run(0.8, 1.3);
    },
  };
}

export type RiverMotion = ReturnType<typeof useRiver>;
