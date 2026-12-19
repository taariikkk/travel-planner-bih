// Geometry of the places compass: real bearings and distances from the destination's centre.
// No runtime imports here: node's test runner loads this file as it is.

export type LatLng = { latitude: number; longitude: number };

/** Ring distances the compass may draw, in kilometres. */
export const RING_STEPS_KM = [0.25, 0.5, 1, 2, 3, 5, 10] as const;

const EARTH_RADIUS_KM = 6371.0088;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from one point to another: 0 = north, clockwise, in [0, 360). */
export function bearingDegrees(from: LatLng, to: LatLng): number {
  const phi1 = toRadians(from.latitude);
  const phi2 = toRadians(to.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

/** The step closest to `value` on a log scale; ties go to the smaller step. */
function nearestStep(value: number): number {
  let best: number = RING_STEPS_KM[0];
  let bestError = Infinity;
  for (const step of RING_STEPS_KM) {
    const error = Math.abs(Math.log(step / value));
    if (error < bestError - 1e-12) {
      best = step;
      bestError = error;
    }
  }
  return best;
}

/** Ascending ring distances; the last one is the outer ring that holds every place. */
export function compassRings(maxKm: number): number[] {
  const last = RING_STEPS_KM[RING_STEPS_KM.length - 1];
  const outer = !Number.isFinite(maxKm) || maxKm <= 0 ? RING_STEPS_KM[0] : RING_STEPS_KM.find((step) => step >= maxKm) ?? last;
  const rings = [nearestStep(outer / 4), nearestStep(outer / 2), outer].filter((ring) => ring <= outer);
  return [...new Set(rings)].sort((left, right) => left - right);
}

/** A place on the compass; the square root keeps equal areas for equal counts, so the centre does not crowd. */
export function compassPoint(bearing: number, distanceKm: number, outerKm: number, radius: number): { x: number; y: number } {
  const share = outerKm > 0 ? Math.min(Math.max(distanceKm, 0), outerKm) / outerKm : 0;
  const r = radius * Math.sqrt(share);
  const theta = toRadians(bearing);
  return { x: r * Math.sin(theta), y: -r * Math.cos(theta) };
}

export function formatRingLabel(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`;
}
