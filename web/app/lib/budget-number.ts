// The big number of the budget pages: where its digits stand, the water in them and the rings on it. Lengths are CSS pixels
// unless said otherwise, times are seconds, and y points down.
// No runtime imports here: node's test runner loads this file as it is, so the outlines of the digits come as an argument.

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/* ---------- The digits ---------- */

/** Lengths in units of the font, `units` to the size of its type. A digit stands on 0. */
export type DigitFont = {
  units: number;
  glyphs: Readonly<Record<string, { advance: number; d: string }>>;
  /** By how much the two digits of a pair move together. */
  kerning: Readonly<Record<string, number>>;
};

/** As a share of the size of their type, like everything that `layDigits` measures. */
export const DIGIT_HEIGHT = 0.7;

export function layDigits(text: string, { units, glyphs, kerning }: DigitFont) {
  let width = 0;
  const digits = [...text].map((char, index) => {
    const x = width + (index > 0 ? kerning[text[index - 1] + char] ?? 0 : 0) / units;
    width = x + glyphs[char].advance / units;
    return { char, x };
  });
  return { digits, width };
}

/** The outline of a whole amount in units of the font, from the left edge of its first digit. One shape is much quicker to change than many. */
export function digitsPath(text: string, font: DigitFont): string {
  return layDigits(text, font).digits
    .map(({ char, x }) => font.glyphs[char].d.replace(/M(-?[\d.]+)/g, (_, from: string) => `M${Math.round(Number(from) + x * font.units)}`))
    .join("");
}

/** The type size that fills the room. It asks for the widest digits, so the number keeps its size while it counts. */
export function numberSize(text: string, font: DigitFont, room: { width: number; height: number }): number {
  const widest = layDigits(text.replace(/\d/g, "0"), font).width;
  return Math.min((0.98 * room.height) / DIGIT_HEIGHT, room.width / widest);
}

/* ---------- The water ---------- */

/** Where the number stands: its left edge, the line under its digits, the size of its type and its width. */
export type NumberBox = { x: number; y: number; size: number; width: number };
/** `level` goes from 0 to 1, `tilt` is in radians, and `time` runs only while the water moves (`waterLife`). */
export type Water = { level: number; tilt: number; time: number };

/** A second wave behind the first gives the water some depth. */
const BEHIND = { phase: 2.2, lift: 5 };
/** The water goes on past the digits, which cut it. */
const BEYOND = 20;
const STEPS = 44;

export function surfaceAt(x: number, box: NumberBox, { level, tilt, time }: Water, phase = 0): number {
  // Its spring swings past the level, never out of the digits.
  const still = mix(box.y + 2, box.y - DIGIT_HEIGHT * box.size, clamp(level, 0, 1.02));
  return still + (x - box.x - box.width / 2) * Math.tan(tilt) + (1.6 + 0.012 * box.size) * Math.sin(x / (0.22 * box.size) - 1.5 * time + phase);
}

/** The two waves and the line on the front one; null when the digits are dry. */
export function waterPaths(box: NumberBox, water: Water, rings: readonly Ring[]): { front: string; back: string; line: string } | null {
  if (water.level < 0.004) return null;
  const from = box.x - BEYOND;
  const to = box.x + box.width + BEYOND;
  const foot = box.y + 0.13 * box.size + BEYOND;
  const surface = (phase: number, lift: number) => Array.from({ length: STEPS + 1 }, (_, step) => {
    const x = mix(from, to, step / STEPS);
    const y = surfaceAt(x, box, water, phase) - lift + 0.8 * ringHeight(x, null, rings);
    return `${step ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join("");
  const filled = (edge: string) => `${edge}L${to.toFixed(1)} ${foot.toFixed(1)}L${from.toFixed(1)} ${foot.toFixed(1)}Z`;
  const line = surface(0, 0);
  return { front: filled(line), back: filled(surface(BEHIND.phase, BEHIND.lift)), line };
}

/** How far the water leans towards an amount that is being written. */
export const tiltFor = (amountKm: number) => (amountKm > 0 ? Math.min(0.16, 0.03 + 0.0075 * Math.sqrt(amountKm)) : 0);

/** How fast the time of the water runs, by the seconds since it was last touched. It stops within five and keeps its shape. */
export function waterLife(seconds: number): number {
  const over = clamp((seconds - 2.5) / 2.5, 0, 1);
  return 1 - over * over * (3 - 2 * over);
}

/* ---------- Rings ---------- */

/** Something touched the water at `x`, `age` seconds ago: in the digits, or at the end of a band. */
export type Ring = { x: number; strength: number; band: number | null; age: number };

/** From then on a ring is too low to be seen. */
export const RING_SECONDS = 2.4;

/** By how much the rings move the water at `x`: in the digits when `band` is null, else in that band. Bands pass them on, ever weaker. */
export function ringHeight(x: number, band: number | null, rings: readonly Ring[]): number {
  let height = 0;
  for (const { x: from, strength, band: touched, age } of rings) {
    if ((touched === null) !== (band === null)) continue;
    const far = Math.abs(x - from);
    const reach = 60 + 620 * age;
    if (far > reach + 120) continue;
    const passedOn = 0.62 ** Math.abs((band ?? 0) - (touched ?? 0));
    height += strength * passedOn * Math.exp(-2.3 * age) * Math.cos(far / 30 - 13 * age) * Math.exp(-((far / (reach + 40)) ** 2));
  }
  return height;
}
