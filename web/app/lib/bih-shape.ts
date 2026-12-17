/**
 * Geometry for the Bosnia and Herzegovina silhouette that frames the home
 * page photos. The shape is scaled around its deepest interior point, so at
 * t = 0 it is large enough to cover the whole viewport (a plain full-bleed
 * photo) and at t = 1 it rests, fully visible, in the middle of the screen.
 */
export type BihShape = {
  size: { readonly width: number; readonly height: number };
  /** Deepest interior point and its distance to the border, in shape units. */
  core: { readonly x: number; readonly y: number; readonly radius: number };
  /** Closed outline as flat [x0, y0, x1, y1, ...] pairs, in shape units. */
  outline: readonly number[];
};

export type BihFrame = {
  /** Screen position of the core point; it stays put while the shape scales. */
  anchorX: number;
  anchorY: number;
  startScale: number;
  endScale: number;
  /** Where the shape's bounding box sits on screen at t = 1. */
  box: { left: number; top: number; width: number; height: number };
};

export type BihFrameOptions = {
  /** Share of the viewport height the resting shape may use. */
  fitHeight?: number;
  /** Share of the viewport width the resting shape may use. */
  fitWidth?: number;
  /** Shift of the resting shape from the vertical centre, in px. */
  offsetY?: number;
};

export function bihFrame(shape: BihShape, width: number, height: number, options: BihFrameOptions = {}): BihFrame {
  const { fitHeight = 0.7, fitWidth = 0.6, offsetY = 0 } = options;
  const endScale = Math.min((height * fitHeight) / shape.size.height, (width * fitWidth) / shape.size.width);
  const boxWidth = shape.size.width * endScale;
  const boxHeight = shape.size.height * endScale;
  const left = (width - boxWidth) / 2;
  const top = (height - boxHeight) / 2 + offsetY;
  const anchorX = left + shape.core.x * endScale;
  const anchorY = top + shape.core.y * endScale;
  // The circle around the core that stays inside the border must reach every viewport corner.
  const reach = Math.max(
    Math.hypot(anchorX, anchorY),
    Math.hypot(width - anchorX, anchorY),
    Math.hypot(anchorX, height - anchorY),
    Math.hypot(width - anchorX, height - anchorY),
  );
  const startScale = Math.max(endScale, (reach / shape.core.radius) * 1.04);
  return { anchorX, anchorY, startScale, endScale, box: { left, top, width: boxWidth, height: boxHeight } };
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Scale at progress t; interpolated geometrically so the zoom feels even. */
export function bihScaleAt(frame: BihFrame, t: number): number {
  return frame.startScale * Math.pow(frame.endScale / frame.startScale, clamp01(t));
}

/** SVG path data of the outline in screen px at progress t. */
export function bihPathAt(shape: BihShape, frame: BihFrame, t: number): string {
  const scale = bihScaleAt(frame, t);
  const offsetX = frame.anchorX - shape.core.x * scale;
  const offsetY = frame.anchorY - shape.core.y * scale;
  const { outline } = shape;
  let d = "";
  for (let i = 0; i < outline.length; i += 2) {
    d += `${i ? "L" : "M"}${(offsetX + outline[i] * scale).toFixed(1)} ${(offsetY + outline[i + 1] * scale).toFixed(1)}`;
  }
  return `${d}Z`;
}
