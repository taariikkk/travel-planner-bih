// The chosen day of the overview as a sky: the sun goes from stop to stop, and the sky takes the colour of that hour.
// No runtime imports: node's test runner loads this file as it is.

/** Sunrise and sunset in minutes after midnight, as `sunTimes` in lib/day-light.ts gives them. */
export type Sun = { rise: number; set: number };

/** For a trip without dates: an even day, never written out. */
export const ANY_DAY: Sun = { rise: 390, set: 1110 };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/* ---------- The colours ---------- */

/** From the lowest layer up. Each one fades in over the one before it, so the sky never dips to black between two. */
export const SKIES = [
  { name: "before", colours: "#0a1521, #122a30 60%, #24474a 98%" },
  { name: "dawn", colours: "#1a2b38, #46444f 47%, #a97566 77%, #e6b68c" },
  { name: "day", colours: "#16464a, #286665 47%, #6fa99d 79%, #b9d6c3" },
  { name: "gold", colours: "#2a3d47, #6b5449 47%, #cf8f52 79%, #f2cd90" },
  { name: "dusk", colours: "#1a2039, #453150 47%, #9a5064 79%, #dd9073" },
  { name: "night", colours: "#090f1f, #111f33 53%, #22405a 98%" },
] as const;

/** How strong each layer is at a minute of the day. Minutes after midnight still belong to the night of this day. */
export function skyAt(minute: number, { rise, set }: Sun): number[] {
  const ramp = (from: number, to: number) => clamp((minute - from) / (to - from), 0, 1);
  return [1, ramp(rise - 55, rise + 5), ramp(rise + 25, rise + 120), ramp(set - 120, set - 25), ramp(set - 12, set + 28), ramp(set + 35, set + 100)];
}

/** 0 on the horizon, 1 at noon, below zero in the night. */
export function sunHeight(minute: number, { rise, set }: Sun): number {
  const share = (minute - rise) / (set - rise);
  if (share < 0) return Math.max(-0.5, share * 3);
  if (share > 1) return Math.max(-0.5, (1 - share) * 3);
  return Math.sin(share * Math.PI);
}

/* ---------- The hours ---------- */

/** A stop of the day: its fixed time ("HH:mm") if it has one, and how long it takes. */
export type SkyStop = { time: string | null; minutes: number };

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** Days start about here when nothing says otherwise. */
const MORNING = 9 * 60 + 45;
const EARLIEST = 5 * 60 + 10;
/** Stops without a time are not guessed further into the night than this while the day still has room for them. */
const LAST_GUESS = 21 * 60 + 30;
const BETWEEN = 15;
/** The least time between two stops. */
const STEP = 10;
/** A time that far before the one before it is on the other side of midnight, as in lib/day-schedule.ts. */
const HALF_DAY = 12 * 60;

function hoursAt(pace: number, fixed: readonly (number | null)[], stops: readonly SkyStop[]): { at: number[]; free: number } {
  const at: number[] = [];
  let free = MORNING - BETWEEN;
  stops.forEach(({ minutes }, index) => {
    const last = at.at(-1);
    let minute = fixed[index];
    if (minute === null) {
      minute = free + BETWEEN * pace;
      // Enough room for this one and for all others that come before the next fixed time.
      const next = fixed.findIndex((one, later) => later > index && one !== null);
      if (next > 0) minute = Math.max(EARLIEST, Math.min(minute, fixed[next]! - STEP * (next - index)));
    } else if (last !== undefined && last - minute > HALF_DAY) minute += 24 * 60;
    if (last !== undefined) minute = Math.max(minute, last + STEP);
    at.push(minute);
    free = minute + minutes * pace;
  });
  return { at, free };
}

/**
 * Where the sun is at each stop, and in the evening, which comes last. A stop without a fixed time gets a guess that is
 * used only for the light: it is never written out as the time of the stop.
 */
export function stopHours(stops: readonly SkyStop[], sun: Sun): number[] {
  const fixed = stops.map(({ time }) => (time === null ? null : minutesOf(time)));
  let day = hoursAt(1, fixed, stops);
  for (const pace of [0.75, 0.5, 0.35, 0.2]) {
    if (fixed.at(-1) !== null || (day.at.at(-1) ?? 0) <= LAST_GUESS) break;
    day = hoursAt(pace, fixed, stops);
  }
  const last = day.at.at(-1) ?? 0;
  return [...day.at, Math.max(last + STEP, Math.min(23 * 60 + 30, Math.max(day.free + 45, sun.set + 110)))];
}

/* ---------- The way of the sun ---------- */

/** A place on the track, from 0 to 1, and the minute of the day there. The stops are the left edges of equal columns. */
export type Knot = readonly [share: number, minute: number];

export function sunPath(hours: readonly number[], sun: Sun): Knot[] {
  const all = hours.length;
  return [
    [-0.5 / all, Math.min(sun.rise - 45, hours[0] - 60)],
    ...hours.map((minute, index): Knot => [index / all, minute]),
    [1, hours[all - 1] + 40],
  ];
}

/** Without stops only the light passes over the day. */
export function freePath({ rise, set }: Sun): Knot[] {
  return [[-0.1, rise - 45], [0.5, (rise + set) / 2], [0.86, set], [1, set + 60]];
}

export function minuteAt(path: readonly Knot[], share: number): number {
  const found = path.findIndex(([at]) => at >= share);
  const next = found < 0 ? path.length - 1 : Math.max(1, found);
  const [fromShare, fromMinute] = path[next - 1];
  const [toShare, toMinute] = path[next];
  return fromMinute + (toMinute - fromMinute) * clamp((share - fromShare) / (toShare - fromShare), 0, 1);
}

/** The clock over the sky, in steps of five minutes: the light is not exact, so the time does not pretend to be. */
export function skyClock(minute: number): string {
  const rounded = Math.round(minute / 5) * 5;
  return `${Math.floor(rounded / 60) % 24}:${String(rounded % 60).padStart(2, "0")}`;
}

/* ---------- The land: ridges of sums of waves, always the same ---------- */

export const LAND = { width: 1760, height: 400 } as const;

function ridge(seed: number, base: number, rise: number, rough: number): string {
  const points: string[] = [];
  for (let x = 0; x <= LAND.width; x += 16) {
    const wave = Math.sin(x / 310 + seed) * 0.5 + Math.sin(x / 137 + seed * 2.7) * 0.3 + Math.sin(x / 61 + seed * 5.1) * 0.13
      + Math.abs(Math.sin(x / 33 + seed * 1.9)) * 0.09 * rough + Math.sin(x / 11 + seed) * 0.018 * rough;
    points.push(`${x} ${(base - wave * rise).toFixed(1)}`);
  }
  return `M${points.join("L")}L${LAND.width} ${LAND.height}L0 ${LAND.height}Z`;
}

/** From the furthest one. `drift` is how many pixels a ridge goes aside while the day passes; the near ones go further. */
export const RIDGES = [
  { path: ridge(1.2, 150, 74, 1.7), drift: 14 },
  { path: ridge(4.1, 228, 62, 1.3), drift: 34 },
  { path: ridge(2.6, 322, 46, 1), drift: 62 },
] as const;

const scatter = (index: number, salt: number) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
/** In percent of the sky, most of them high above the land. */
export const STARS = Array.from({ length: 70 }, (_, index) => ({
  x: (scatter(index, 1) * 100).toFixed(1),
  y: (scatter(index, 2) ** 1.4 * 40).toFixed(1),
  radius: (0.6 + scatter(index, 3) * 1.1).toFixed(1),
  opacity: (0.35 + scatter(index, 4) * 0.65).toFixed(2),
}));
