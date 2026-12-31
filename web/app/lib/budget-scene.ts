// Where things stand on the budget pages: the photo with its uneven edges, the number in its room, and how far the page
// moves for a form. Lengths are CSS pixels and y points down.
// No runtime imports here: node's test runner loads this file as it is.
import type { NumberBox } from "./budget-number";

/** From here on the photo stands beside the budget. The same query stands in budget.module.css. */
export const WIDE_QUERY = "(min-width: 900px)";

type Point = readonly [x: number, y: number];
type Room = { width: number; height: number };

const mix = (from: number, to: number, share: number) => from * (1 - share) + to * share;
/** From -1 to 1, uneven like a bank and the same every time. */
const uneven = (x: number, seed: number) => 0.62 * Math.sin(x / 190 + seed) + 0.28 * Math.sin(x / 83 + 2.3 * seed) + 0.1 * Math.sin(x / 37 + 1.7 * seed);

/* ---------- The photos ---------- */

/** Where the photo of a trip ends beside its budget: 28 % of a page 900 px wide, 35.5 % from 1200 px. `--edge` in the CSS says the same. */
export const photoEdge = (width: number) => Math.max(252, Math.min(0.58 * width - 270, 0.355 * width));
/** Where the photos of all trips end: 42 % of a page 900 px wide, 46.8 % from 1200 px. Also `--edge`. */
export const rowsEdge = (width: number) => Math.max(378, Math.min(0.612 * width - 173, 0.468 * width));

/** The outline runs this far past the window, where nobody sees it. */
const BEYOND = 20;
/** So many points on its upper edge, its right one and its foot: the same in every outline, so that one can turn into another. */
const POINTS = { top: 12, side: 40, foot: 24 } as const;
const along = (count: number, point: (share: number) => Point) => Array.from({ length: count }, (_, step) => point(step / (count - 1)));

/** The photo of a trip in a scene of this size: beside the budget, or above it on a phone. */
export function photoOutline({ width, height, wide }: Room & { wide: boolean }): Point[] {
  const side = (y: number) => (wide ? photoEdge(width) + 13 * uneven(1.5 * y, 1.2) : width + BEYOND);
  const foot = (x: number) => (wide ? height - 6 + 9 * uneven(1.4 * x, 0.8) : height + 6 * uneven(1.4 * x, 0.8));
  const corner = side(height);
  return [
    ...along(POINTS.top, (share): Point => [mix(-BEYOND, side(-BEYOND), share), -BEYOND]),
    ...along(POINTS.side, (share): Point => {
      const y = mix(-BEYOND, foot(corner), share);
      return [side(y), y];
    }),
    ...along(POINTS.foot, (share): Point => {
      const x = mix(corner, -BEYOND, share);
      return [x, foot(x)];
    }),
  ];
}

type RowPlace = { width: number; height: number; index: number; wide: boolean };

/** One row of the list of all budgets. Two neighbours share the wave between them, so the gap is as wide all along. */
export function rowOutline({ width, top, height, index, wide }: RowPlace & { top: number }): Point[] {
  const side = (y: number) => (wide ? rowsEdge(width) + 15 * uneven(1.7 * y, 4.2) : width + BEYOND);
  const ledge = (x: number, at: number) => {
    if (at > 0) return (wide ? 6 : 4) * uneven(1.3 * x, 1.9 * at);
    return wide ? -14 : 4 * uneven(1.3 * x, 3);
  };
  const foot = top + height;
  const [upper, lower] = [side(top), side(foot)];
  return [
    ...along(POINTS.top, (share): Point => {
      const x = mix(-BEYOND, upper, share);
      return [x, top + ledge(x, index)];
    }),
    ...along(POINTS.side, (share): Point => {
      const y = mix(top, foot, share);
      return [side(y), y + mix(ledge(upper, index), ledge(lower, index + 1), share)];
    }),
    ...along(POINTS.foot, (share): Point => {
      const x = mix(lower, -BEYOND, share);
      return [x, foot + ledge(x, index + 1)];
    }),
  ];
}

export const between = (from: readonly Point[], to: readonly Point[], share: number): Point[] => (
  from.map(([x, y], index) => [mix(x, to[index][0], share), mix(y, to[index][1], share)])
);

/** For `clip-path`, measured from `down` pixels further down. */
export const outlinePath = (points: readonly Point[], down = 0) => (
  `${points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${(y - down).toFixed(1)}`).join("")}Z`
);

/** Where a whole photo lies: its left upper corner and its size. */
export type Lies = readonly [x: number, y: number, width: number, height: number];

/** Fills a frame, with `focus` (a share of its height) seen. `seen` is the height that is not cut off, when that changes and the photo should not. */
function cover({ width, height }: Room, aspect: number, focus: number, seen = height): Lies {
  const own = Math.max(width, height * aspect);
  return [(width - own) / 2, (seen - own / aspect) * focus, own, own / aspect];
}

/** The edges of a photo stand this far outside of its row, so that they never show. */
const AROUND = 16;
/** The photo on a row, from the upper edge of that row. It only slides when the row grows, and keeps its size. */
export function coverRow({ width, height, index, wide }: RowPlace, aspect: number, focus: number): Lies {
  const highest = index === 0 ? 372 : 206;
  const [x, y, ...size] = cover({ width: (wide ? rowsEdge(width) : width) + 26, height: highest + 2 * AROUND }, aspect, focus, height + 2 * AROUND);
  return [x, y - AROUND, ...size];
}

/** The photo of a trip, from the top of the scene. A band that opens makes the scene higher than the window, and the photo is ready for that. */
export function coverTrip({ width, height, wide, screen }: Room & { wide: boolean; screen: number }, aspect: number, focus: number): Lies {
  const frame = wide ? { width: photoEdge(width) + 26, height: Math.max(height + 8, screen + 130) } : { width: width + 26, height: height + 8 };
  return cover(frame, aspect, focus);
}

/* ---------- The number ---------- */

/** The height that `numberSize` fills, and how far a comma hangs below the digits, both as shares of the size of the type. */
const DIGITS = 0.7 / 0.98;
const TAIL = 0.172;
/** That much of the comma may stand between the room and the words below it. */
const BELOW = { wide: 18, phone: 14 } as const;
/** On a phone the middle of the digits stays near the middle of the room, whatever their size. */
const LOW = 0.36;

/** What the digits may fill. Beside them the currency needs its place, and a phone goes without it; below them the comma does. */
export const numberRoom = ({ width, height }: Room, wide: boolean): Room => (wide
  ? { width: width - 84, height: Math.min(height, (height + BELOW.wide) / (1 + TAIL / DIGITS)) }
  : { width: width - 4, height: Math.min(height, (DIGITS * (0.5 * height + BELOW.phone)) / (LOW + TAIL)) });

/** Where they stand in it, from its upper left corner. `width` is that of the digits as a share of `size`. */
export const standNumber = ({ height }: Room, size: number, width: number, wide: boolean): NumberBox => ({
  x: -0.035 * size,
  y: wide ? height - Math.max(0, TAIL * size - BELOW.wide) : 0.5 * height + LOW * size,
  size,
  width: width * size,
});

/* ---------- The form ---------- */

const UNDER_HEADER = { wide: 100, phone: 84 } as const;
const AIR = 40;

/** How far the page has to move to show a form that goes from `top` to `bottom` of the screen; less than 0 is up. */
export function scrollToShow({ top, bottom, screen, wide }: { top: number; bottom: number; screen: number; wide: boolean }): number {
  if (!wide) return top - UNDER_HEADER.phone;
  const highest = top - UNDER_HEADER.wide;
  return highest < 0 ? highest : Math.max(0, Math.min(highest, bottom + AIR - screen));
}
