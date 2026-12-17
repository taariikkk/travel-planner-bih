"use client";

import { useMotionValue, useTransform, type MotionValue } from "motion/react";
import { useEffect, useState, type RefObject } from "react";
import { BIH_CORE, BIH_OUTLINE, BIH_SIZE } from "../../lib/bih-geo";
import { bihFrame, bihPathAt, type BihFrame, type BihShape } from "../../lib/bih-shape";

export const BIH_SHAPE: BihShape = { size: BIH_SIZE, core: BIH_CORE, outline: BIH_OUTLINE };

type Options = { offsetY?: number; compactOffsetY?: number };

/**
 * Clips a full-screen stage to the outline of Bosnia and Herzegovina.
 * `progress` 0 shows the stage full-bleed, 1 shows the whole country at rest.
 */
export function useBihWindow(stageRef: RefObject<HTMLElement | null>, progress: MotionValue<number>, options: Options = {}) {
  const { offsetY = -0.03, compactOffsetY = -0.08 } = options;
  const frame = useMotionValue<BihFrame | null>(null);
  const [box, setBox] = useState<BihFrame["box"] | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const { width, height } = stage.getBoundingClientRect();
      if (!width || !height) return;
      const compact = width < 700;
      const next = bihFrame(BIH_SHAPE, width, height, {
        fitHeight: compact ? 0.6 : 0.7,
        fitWidth: compact ? 0.86 : 0.6,
        offsetY: height * (compact ? compactOffsetY : offsetY),
      });
      frame.set(next);
      setBox(next.box);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stageRef, frame, offsetY, compactOffsetY]);

  const d = useTransform(() => {
    const current = frame.get();
    return current ? bihPathAt(BIH_SHAPE, current, progress.get()) : "";
  });
  // Before the first measurement, or fully open, the stage is left unclipped.
  const clipPath = useTransform(() => (frame.get() && progress.get() > 0.001 ? `path("${d.get()}")` : "none"));

  return { box, d, clipPath };
}

/** Smooth in-out curve for scroll ranges. */
export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
