// Geometry of the arrival: the full-screen photo closes into a lens on the destination's spot on the BiH plate.
// No runtime imports here: node's test runner loads this file as it is. BIH_SIZE and BIH_PROJECTION come from callers.

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type Box = { left: number; top: number; width: number; height: number };
export type ArrivalMode = "lens" | "map" | "photo" | "plain";

/** Shares of the arrival's scroll progress (0 = section top at the viewport top, 1 = section end at its bottom). */
export const ARRIVAL_TIMING = { copyFadeStart: 0.05, copyFadeEnd: 0.3, irisStart: 0.08, irisEnd: 0.62, revealAt: 0.6 } as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** lens: photo closes into the plate; map: the plate is the hero; photo: a still photo; plain: the plate without a pin. */
export function arrivalMode({ hasPhoto, hasCoordinates }: { hasPhoto: boolean; hasCoordinates: boolean }): ArrivalMode {
  if (hasPhoto) return hasCoordinates ? "lens" : "photo";
  return hasCoordinates ? "map" : "plain";
}

/** Where the outline sits on the stage: right of the copy on wide screens, the upper part of a phone. */
export function plateLayout(stage: Size, compact: boolean, aspect: number): Box {
  const [x0, x1, y0, y1] = compact ? [0.06, 0.94, 0.16, 0.6] : [0.38, 0.95, 0.12, 0.9];
  const areaWidth = (x1 - x0) * stage.width;
  const areaHeight = (y1 - y0) * stage.height;
  const width = Math.min(areaWidth, areaHeight * aspect);
  const height = width / aspect;
  return {
    left: x0 * stage.width + (areaWidth - width) / 2,
    top: y0 * stage.height + (areaHeight - height) / 2,
    width,
    height,
  };
}

/** A point in outline units (BIH_SIZE space) on the stage. */
export function plateToStage(plate: Box, point: readonly [number, number], source: Size): Point {
  return { x: plate.left + (point[0] / source.width) * plate.width, y: plate.top + (point[1] / source.height) * plate.height };
}

/**
 * The photo layer at progress t. clip-path circle(clipRadius at 50% 50%) sits on the same element as
 * translate(x, y) scale(scale); at t = 1, clipRadius · scale equals lensRadius and the lens shows the whole photo.
 */
export function lensFrame(stage: Size, pin: Point, lensRadius: number, t: number) {
  const progress = clamp01(t);
  const { width, height } = stage;
  const startClip = (Math.hypot(width, height) / 2) * 1.02;
  const endClip = Math.min(width, height) / 2;
  const endScale = lensRadius / endClip;
  // Geometric shrink reads as uniform; k runs 0 → 1 in step with it, so the photo's centre glides onto the pin.
  const scale = endScale ** progress;
  const k = endScale === 1 ? progress : (1 - scale) / (1 - endScale);
  return {
    x: (pin.x - width / 2) * k,
    y: (pin.y - height / 2) * k,
    scale,
    // The corners round off first, then the circle shrinks with the photo.
    clipRadius: startClip + (endClip - startClip) * Math.min(1, progress / 0.35),
  };
}

/** Facts sit on the side of the lens with more room. */
export function calloutSide(pin: Point, stage: Size): "left" | "right" {
  return pin.x > (stage.width * 2) / 3 ? "left" : "right";
}

/** Water names that would sit on the pin are left out. */
export function visibleWaterLabels<T extends { label: readonly [number, number] }>(
  rivers: readonly T[], pin: readonly [number, number], minDistance: number,
): T[] {
  return rivers.filter((river) => Math.hypot(river.label[0] - pin[0], river.label[1] - pin[1]) >= minDistance);
}

/** Below 3 km the line would be shorter than the lens itself. */
export function shouldDrawSarajevoLine(distanceKm: number | null | undefined): boolean {
  return typeof distanceKm === "number" && Number.isFinite(distanceKm) && distanceKm >= 3;
}
