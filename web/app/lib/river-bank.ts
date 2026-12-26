/**
 * The banks of the river on the login and register screens. The video is clipped to `riverPath`: upright on wide
 * screens, where both sides are banks because the river crosses from one form to the other, and a band across the top
 * on phones, wavy only below.
 *
 * All numbers are screen pixels inside the river's own box. The box is wider than the water it shows: each bank rests
 * BANK_REACH inside its edge, so a wave can swing that far either way without being cut.
 */
export const BANK_REACH = 48;

export type RiverRun = "upright" | "across";

export type BankState = {
  /** 0 at rest, 1 while the river runs. */
  surge: number;
  /** Where the wave is along the bank; growing it makes the wave travel. */
  phase: number;
  /** How far the water leans toward the form, 1 for the field in use. */
  lean: number;
  /** Where along the bank it leans. */
  leanAt: number;
};

const STEP = 20;
const REST_WAVE = 17;
const SURGE_WAVE = 28;
const LEAN = 44;
const LEAN_SPREAD = 84;

/** Distance of the bank from its resting line at `along`; positive is toward the land, always under BANK_REACH. */
export function bankOffset(along: number, { surge, phase, lean, leanAt }: BankState): number {
  const wave = Math.sin(along / 96 - phase) * 0.7 + Math.sin(along / 41 - phase * 1.6 + 1.3) * 0.3;
  const bulge = Math.exp(-(((along - leanAt) / LEAN_SPREAD) ** 2));
  const offset = wave * (REST_WAVE + SURGE_WAVE * surge) + bulge * LEAN * lean;
  // Flattens softly toward the reach instead of being cut off at it.
  return BANK_REACH * Math.tanh(offset / BANK_REACH);
}

type Point = readonly [x: number, y: number];

const at = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** A smooth line through the points: each one bends the curve between the midpoints beside it. */
function curve(points: readonly Point[]): string {
  let d = at(points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nextX, nextY] = points[i + 1];
    d += `Q${at([x, y])} ${at([(x + nextX) / 2, (y + nextY) / 2])}`;
  }
  return `${d}L${at(points[points.length - 1])}`;
}

/** One bank as points from the start to the end of the river, `inset` px inside the water. */
function bankPoints(length: number, state: BankState, place: (along: number, offset: number) => Point): Point[] {
  const count = Math.max(2, Math.ceil(length / STEP));
  return Array.from({ length: count + 1 }, (_, index) => {
    const along = (length * index) / count;
    return place(along, bankOffset(along, state));
  });
}

function banks(width: number, height: number, state: BankState, run: RiverRun, inset: number): Point[][] {
  if (run === "across") {
    return [bankPoints(width, state, (along, offset) => [along, height - BANK_REACH + offset - inset])];
  }
  // The two banks are not mirror images: the far one carries the wave a little later.
  return [
    bankPoints(height, { ...state, phase: state.phase + 1.9 }, (along, offset) => [BANK_REACH - offset + inset, along]),
    bankPoints(height, state, (along, offset) => [width - BANK_REACH + offset - inset, along]),
  ];
}

/** Closed outline of the water, for `clip-path: path()`. Empty until the box has a size. */
export function riverPath(width: number, height: number, state: BankState, run: RiverRun): string {
  if (!(width > 0 && height > 0)) return "";
  if (run === "across") return `M0 0L${curve(banks(width, height, state, run, 0)[0])}L${at([width, 0])}Z`;
  const [left, right] = banks(width, height, state, run, 0);
  return `M${curve(left)}L${curve(right.reverse())}Z`;
}

/** An open line along every bank, `inset` px into the water, like the depth lines of a printed map. */
export function riverLine(width: number, height: number, state: BankState, run: RiverRun, inset: number): string {
  if (!(width > 0 && height > 0)) return "";
  return banks(width, height, state, run, inset).map((points) => `M${curve(points)}`).join("");
}
