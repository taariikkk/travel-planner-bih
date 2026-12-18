// Places real coordinates on the BiH outline drawing from bih-geo.ts.
// No relative imports here: node's test runner loads this file as it is.

export type BihProjection = { minLon: number; maxLat: number; kScale: number; scale: number };
export type MapPoint = readonly [x: number, y: number];

const KILOMETRES_PER_DEGREE = 111.32;

/** Returns the point in outline units, or null without coordinates or well outside the drawing. */
export function projectToBih(
  projection: BihProjection,
  size: { width: number; height: number },
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  margin = 40,
): MapPoint | null {
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const x = (longitude - projection.minLon) * projection.kScale;
  const y = (projection.maxLat - latitude) * projection.scale;
  if (x < -margin || x > size.width + margin || y < -margin || y > size.height + margin) return null;
  return [x, y];
}

/** Outline units for a distance on the ground; the projection keeps both axes equal at its middle latitude. */
export function kilometresToUnits(projection: BihProjection, kilometres: number): number {
  return (kilometres / KILOMETRES_PER_DEGREE) * projection.scale;
}
