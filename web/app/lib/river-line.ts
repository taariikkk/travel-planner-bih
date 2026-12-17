/**
 * A meandering river line drawn in screen pixels, so its bends keep their
 * shape at every width. Points along it are found by arc length, which is how
 * SVG `pathLength` draws a stroke, so markers sit exactly where the drawn line
 * reaches them.
 */
export type RiverLine = {
  d: string;
  length: number;
  /** Point at a fraction (0..1) of the line's length. */
  pointAt: (fraction: number) => readonly [number, number];
};

type Point = readonly [number, number];

/**
 * @param bends vertical offsets of evenly spaced control points, in -1..1, scaled by `amplitude`.
 */
export function riverLine(width: number, height: number, bends: readonly number[], amplitude = height * 0.32): RiverLine {
  const middle = height / 2;
  const step = width / (bends.length - 1);
  const points: Point[] = bends.map((bend, index) => [index * step, middle + bend * amplitude]);

  // Catmull-Rom through the points, expressed as cubic Béziers.
  const segments: [Point, Point, Point, Point][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    segments.push([p1, c1, c2, p2]);
  }

  const round = (value: number) => Math.round(value * 10) / 10;
  const d = segments.reduce(
    (path, [, c1, c2, end]) => `${path}C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(end[0])} ${round(end[1])}`,
    `M${round(points[0][0])} ${round(points[0][1])}`,
  );

  // Sample the curve densely and keep cumulative lengths for arc-length lookups.
  const samples: Point[] = [];
  const lengths: number[] = [];
  const perSegment = 48;
  for (const [a, b, c, e] of segments) {
    for (let s = samples.length ? 1 : 0; s <= perSegment; s++) {
      const t = s / perSegment;
      const u = 1 - t;
      const x = u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * e[0];
      const y = u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * e[1];
      const previous = samples[samples.length - 1];
      lengths.push(previous ? lengths[lengths.length - 1] + Math.hypot(x - previous[0], y - previous[1]) : 0);
      samples.push([x, y]);
    }
  }
  const length = lengths[lengths.length - 1];

  function pointAt(fraction: number): Point {
    const target = Math.min(1, Math.max(0, fraction)) * length;
    let low = 0;
    let high = lengths.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (lengths[mid] < target) low = mid + 1;
      else high = mid;
    }
    if (low === 0) return samples[0];
    const span = lengths[low] - lengths[low - 1] || 1;
    const k = (target - lengths[low - 1]) / span;
    const [x0, y0] = samples[low - 1];
    const [x1, y1] = samples[low];
    return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
  }

  return { d, length, pointAt };
}
