// The five bands of the budget pages: their colours, how far each amount goes, their outlines, and the water that pours from
// the number into one of them. Lengths are CSS pixels, times are seconds, and y points down.
// No runtime imports here: node's test runner loads this file as it is.
import type { CategoryTotal, ExpenseCategory, TripBudget } from "./api";
import type { NumberBox } from "./budget-number";

type Point = readonly [x: number, y: number];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** Tenths are enough. This runs for every point of every frame, where `toFixed` would take most of the time. */
const tenth = (value: number) => Math.round(value * 10) / 10;
const drawn = (points: readonly Point[]) => points.map(([x, y], index) => `${index ? "L" : "M"}${tenth(x)} ${tenth(y)}`).join("");

/** Never alone: the name of the category stands next to its colour. `light` is for edges and small marks, `ink` for text on `fill`. */
export const CATEGORY_COLORS: Readonly<Record<ExpenseCategory, { fill: string; light: string; ink: string }>> = {
  accommodation: { fill: "#9c4f97", light: "#d59bd0", ink: "#fbf1fa" },
  food: { fill: "#f0c04f", light: "#f4cd71", ink: "#241b04" },
  transport: { fill: "#3f93dd", light: "#86bff0", ink: "#04121f" },
  activities: { fill: "#ec6238", light: "#f59376", ink: "#260a02" },
  other: { fill: "#b9ad95", light: "#cfc5b0", ink: "#1b170f" },
};
export const EMPTY_BAND = "#1b342d";
/** Of the `light` colour, for an amount that is not saved yet. More of it, and the name on top could no longer be read. */
export const GHOST_OPACITY = 0.35;

/* ---------- How far an amount goes ---------- */

/** `grown` is 1 as soon as anything was spent, `share` compares with the largest category. Springs move these, not the pixels. */
export type BandShare = { grown: number; share: number };

const largestOf = (byCategory: readonly CategoryTotal[]) => Math.max(...byCategory.map(({ amountKm }) => amountKm));

export function bandShares(byCategory: readonly CategoryTotal[]): BandShare[] {
  const largest = largestOf(byCategory);
  return byCategory.map(({ amountKm }) => (amountKm > 0 ? { grown: 1, share: amountKm / largest } : { grown: 0, share: 0 }));
}

/** The parts of a thin band without names or amounts: what every category took of the plan, or of all that was spent when that is more. */
export function thinBand({ byCategory, plannedKm, totalKm }: Pick<TripBudget, "byCategory" | "plannedKm" | "totalKm">): { category: ExpenseCategory; share: number }[] {
  const whole = Math.max(plannedKm ?? 0, totalKm);
  return byCategory.filter(({ amountKm }) => amountKm > 0).map(({ category, amountKm }) => ({ category, share: amountKm / whole }));
}

/**
 * What stands in the rows, measured on the page, since names and amounts are longer in one language or trip than in another.
 * `start` is where the names start and `end` where the buttons end, from the left edge of the bands; `name` and `amount` are
 * the widths of the longest ones.
 */
export type BandText = { start: number; end: number; name: number; amount: number };
/** Lengths of the coloured part: over the names, how much farther for the largest amount, and up to the buttons. */
export type BandRoom = { name: number; full: number; reach: number };

/** The amounts end this far before the end of the row, which is where the button stands. */
export const amountInset = (wide: boolean) => (wide ? 62 : 56);

export function bandRoom({ start, end, name, amount }: BandText, wide: boolean): BandRoom {
  // Also holds the round end of the band.
  const gap = wide ? 22 : 12;
  const named = start + name + gap;
  const reach = end - amountInset(wide);
  return { name: named, full: Math.max(0, reach - amount - gap - named), reach };
}

/** Any amount colours the whole name, however small it is next to the largest. */
export const bandLength = ({ grown, share }: BandShare, { name, full }: BandRoom) => Math.max(0, grown) * name + Math.max(0, share) * full;

/** Where the band would end with an amount, more than 0, that is not saved yet. At least a little farther, so that a coffee shows as well. */
export function ghostLength(byCategory: readonly CategoryTotal[], category: ExpenseCategory, amountKm: number, room: BandRoom): number {
  const largest = largestOf(byCategory) || amountKm;
  const spent = byCategory.find((total) => total.category === category)?.amountKm ?? 0;
  return Math.min(room.reach, bandLength({ grown: 1, share: spent / largest }, room) + Math.max(8, (amountKm / largest) * room.full));
}

/* ---------- Outlines ---------- */

/** One row, from under the photo to the edge of the window. `open` is how much farther down it goes for what it shows inside. */
export type Band = { index: number; left: number; right: number; top: number; height: number; open: number };

/** From -1 to 1, uneven like a bank and the same every time. */
const uneven = (x: number, seed: number) => 0.62 * Math.sin((1.6 * x) / 190 + seed) + 0.28 * Math.sin((1.6 * x) / 83 + 2.3 * seed) + 0.1 * Math.sin((1.6 * x) / 37 + 1.7 * seed);

const upperEdge = ({ index, top }: Band, x: number) => top + 3.2 * uneven(x, index + 1);
const lowerEdge = ({ index, top, height, open }: Band, x: number) => top + height + open + 3.2 * uneven(x, index + 2.2);
/** The colour keeps its height while the band opens below it, where its edge is calmer. */
const colourEdge = ({ index, top, height, open }: Band, x: number) =>
  top + height + mix(3.2 * uneven(x, index + 2.2), 1.6 * uneven(x, index + 5), clamp(open / 24, 0, 1));

const STEPS = 26;
const along = (from: number, to: number, edge: (x: number) => number) => Array.from({ length: STEPS + 1 }, (_, step): Point => {
  const x = mix(from, to, step / STEPS);
  return [x, edge(x)];
});

export const trackPath = (band: Band) =>
  `${drawn([...along(band.left, band.right, (x) => upperEdge(band, x)), ...along(band.right, band.left, (x) => lowerEdge(band, x))])}Z`;

/** The coloured part up to `end`, which is round, sways with `time` and is pushed by `ripple`; and the light on its upper edge. */
export function bandPaths(band: Band, end: number, time: number, ripple: number): { fill: string; line: string } {
  const above = along(band.left, end, (x) => upperEdge(band, x));
  const nose = Array.from({ length: 5 }, (_, step): Point => {
    const share = (step + 1) / 6;
    const y = mix(upperEdge(band, end), colourEdge(band, end), share);
    return [end + 7 * Math.sin(Math.PI * share) + 2.6 * Math.sin(y / 9 + 1.6 * time + band.index) + 0.7 * ripple, y];
  });
  const below = along(end, band.left, (x) => colourEdge(band, x));
  return { fill: `${drawn([...above, ...nose, ...below])}Z`, line: drawn(above.map(([x, y]) => [x, y + 1])) };
}

/* ---------- The water that pours over ---------- */

/** When it reaches the band, which is when the money moves, and when the last of it is gone. */
export const POUR = { hit: 0.27, over: 0.82 } as const;

export type PourWay = { x: number; top: number; bottom: number };

/** From the water in the number, whose surface is at `surface`, into the coloured part of a band that goes to `end`. */
export const pourWay = (number: NumberBox, surface: number, band: Band, end: number): PourWay => ({
  x: Math.min(end - 26, number.x + 0.86 * number.width),
  top: Math.max(surface, number.y - 0.3 * number.size),
  bottom: band.top + 0.45 * band.height,
});

/** `back` runs up into the digits again. Null before the first drop and after the last. */
export function pourPath({ x, top, bottom, amountKm, wide }: PourWay & { amountKm: number; wide: boolean }, seconds: number, back: boolean): string | null {
  const first = clamp(seconds / POUR.hit, 0, 1) ** 1.7;
  const last = clamp((seconds - 0.38) / 0.36, 0, 1) ** 2;
  const [from, to] = back ? [1 - first, 1 - last] : [last, first];
  if (to - from < 0.02) return null;
  const widest = clamp(7 + 1.1 * Math.sqrt(amountKm), 9, 26) * (wide ? 1 : 0.7);
  const middle = Array.from({ length: 17 }, (_, step) => {
    const share = step / 16;
    const way = mix(from, to, share);
    const y = mix(top, bottom, way);
    return { x: x + 3 * Math.sin(y / 26 - 14 * seconds), y, half: widest * (0.42 + 0.58 * Math.sin(Math.PI * (0.1 + 0.8 * share))) * (1 - 0.25 * way) };
  });
  const side = (sign: -1 | 1) => middle.map((at): Point => [at.x + sign * at.half, at.y]);
  return `${drawn([...side(-1), ...side(1).reverse()])}Z`;
}

export const SPLASH_SECONDS = 0.62;

/** The drops that fly up where the water hits, measured from there. */
export function splashDrops(seconds: number): { x: number; y: number; r: number }[] {
  if (seconds >= SPLASH_SECONDS) return [];
  return Array.from({ length: 8 }, (_, drop) => ({
    x: (41 * (drop - 3.5) + 12 * Math.sin(9 * drop)) * seconds,
    y: -(189 + 81 * Math.abs(Math.sin(5.3 * drop))) * seconds + 450 * seconds * seconds,
    r: (2.7 + 3 * Math.abs(Math.sin(2.3 * drop))) * (1 - seconds / 0.7),
  }));
}
