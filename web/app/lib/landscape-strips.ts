// The nine landscapes of /recommendations as geometry: how wide each one is, the river banks between them, and what has
// to fit inside. Numbers are CSS pixels, and x is measured along the whole row of landscapes.
// No runtime imports here: node's test runner loads this file as it is.

/** From here on the landscapes stand from edge to edge; on anything narrower they are swiped. The CSS holds the same query. */
export const WIDE_QUERY = "(min-width: 900px)";

/** How far a picture reaches past its landscape, so a bank can lean out and still have something to show. */
export const SPILL = { wide: 30, phone: 12 } as const;

/** The size a landscape photo is laid out in before it is scaled (3:4, as build-landscapes.mjs cuts it). */
export const PHOTO = { width: 525, height: 700 } as const;

export type Point = readonly [x: number, y: number];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const mix = (from: number, to: number, share: number) => from + (to - from) * share;
export const smooth = (value: number) => { const share = clamp(value, 0, 1); return share * share * (3 - 2 * share); };

/** On a phone: wide enough to press, and wide enough to read its name. */
const CLOSED = 46;
const OPEN = 164;
/** Beside a computer: a name in small letters still fits, and the landscape under the mouse is still the wider one. */
const NARROWEST = 68;
const NARROWEST_NEAR = 88;

type Strips = { picked: readonly boolean[]; hovered: number | null; width: number; wide: boolean };

/** Where every landscape begins, and at the end where the last one stops. */
export function stripEdges({ picked, hovered, width, wide }: Strips): number[] {
  const any = picked.some(Boolean);
  let strips: number[];
  if (wide) {
    const weights = picked.map((open, index) => {
      const near = index === hovered;
      if (open) return near ? 2.8 : 2.6;
      return near ? (any ? 1.65 : 1.95) : 1;
    });
    const sum = weights.reduce((total, weight) => total + weight, 0);
    const least: number[] = picked.map((open, index) => (open ? 0 : index === hovered ? NARROWEST_NEAR : NARROWEST));
    const held = weights.map((weight, index) => (weight / sum) * width < least[index]);
    const free = width - least.reduce((total, narrow, index) => total + (held[index] ? narrow : 0), 0);
    const sharing = weights.reduce((total, weight, index) => total + (held[index] ? 0 : weight), 0);
    strips = weights.map((weight, index) => (held[index] ? least[index] : (weight / sharing) * free));
  } else if (!any) {
    strips = picked.map(() => width / picked.length);
  } else {
    strips = picked.map((open) => (open ? OPEN : CLOSED));
    const left = width - strips.reduce((total, strip) => total + strip, 0);
    const closed = picked.filter((open) => !open).length;
    if (left > 0 && closed > 0) strips = strips.map((strip, index) => (picked[index] ? strip : strip + left / closed));
  }
  const edges = [0];
  for (const strip of strips) edges.push(edges[edges.length - 1] + strip);
  return edges;
}

/** How dark a landscape is, from 0 to 1, and how big its name is against the full size. `any`: at least one is picked. */
export function stripLook({ open, near, any }: { open: boolean; near: boolean; any: boolean }): { veil: number; name: number } {
  if (open) return { veil: 0, name: 1 };
  if (near) return { veil: 0.06, name: any ? 0.62 : 0.8 };
  return any ? { veil: 0.56, name: 0.44 } : { veil: 0.2, name: 0.56 };
}

/** The spring of a bank. Those next to the touched landscape move first and pull the others along. */
export function bankStiffness(bank: number, touched: number): number {
  return 150 / (1 + 0.16 * Math.abs(bank - 0.5 - touched));
}

const TURN = Math.PI * 2;
/** How many pieces a bank is drawn in. softPath rounds them, so this is enough for the tallest screen. */
const STEPS = 28;

/** Every bank has its own bends, and the same ones on every visit. */
const BENDS = Array.from({ length: 16 }, (_, bank) => {
  const random = (salt: number) => { const value = Math.sin((bank + 1) * 127.1 + salt * 311.7) * 43758.5; return value - Math.floor(value); };
  return { size: 13 + random(1) * 6, turns: 1 + (bank % 3) * 0.28, start: random(2) * TURN, detail: random(3) * TURN };
});

/** The top of the landscapes: one low swell over all of them. */
export function crest(x: number, wide: boolean): number {
  return wide ? 16 + 5.6 * Math.sin(x / 66 + 0.6) + 5 * Math.sin(x / 151 + 2) : 8 + 4 * Math.sin(x / 62 + 1);
}

type Bank = {
  /** How many landscapes there are: the first and the last bank are the straight edges of the page. */
  count: number;
  height: number;
  wide: boolean;
  /** Pixels per second. A bank that moves ripples, and lies still again once it has arrived. */
  speed: number;
  /** Seconds, for the ripple. */
  time: number;
};

/** The bank that stands at `x`, from the crest down to a little below the foot. Both of its landscapes are cut along it. */
export function bankLine(bank: number, x: number, { count, height, wide, speed, time }: Bank): Point[] {
  const spill = wide ? SPILL.wide : SPILL.phone;
  const foot = height + 3;
  const { size, turns, start, detail } = BENDS[bank];
  const bends = wide ? 1 : 0.3;
  const ripple = clamp(Math.abs(speed) * 0.014, 0, wide ? 12 : 4);

  const lean = (y: number) => {
    if (bank === 0) return -spill;
    if (bank === count) return spill;
    // Near the foot the bank straightens, because the name and the line under it stand there.
    const calm = 1 - 0.82 * smooth((y / height - 0.58) / 0.24);
    const along = (TURN * turns * y) / (wide ? 560 : 340);
    const bend = bends * size * (Math.sin(along + start) + 0.32 * Math.sin(2.1 * along + detail));
    return clamp(calm * (bend + ripple * Math.sin(y / 46 - time * 11 + bank)), -spill, spill);
  };

  // The crest is not level, so where the bank meets it depends on how far the bank leans there.
  const head = crest(x + lean(crest(x, wide)), wide);
  return Array.from({ length: STEPS + 1 }, (_, step): Point => { const y = mix(head, foot, step / STEPS); return [x + lean(y), y]; });
}

/** The sides of one landscape, clockwise: along the crest, down its right bank and back up the left one. */
export function stripOutline(left: readonly Point[], right: readonly Point[], wide: boolean): Point[][] {
  const from = left[0][0];
  const to = right[0][0];
  const top = Array.from({ length: 11 }, (_, index): Point => { const x = mix(from, to, index / 10); return [x, crest(x, wide)]; });
  return [top, [...right], [...left].reverse()];
}

const place = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** Lines as one SVG path, each going on from the end of the one before. Corners inside a line are rounded, its ends stay. */
export function softPath(...lines: readonly (readonly Point[])[]): string {
  let path = "";
  for (const line of lines) {
    path += `${path ? "L" : "M"}${place(...line[0])}`;
    for (let index = 1; index < line.length - 1; index += 1) {
      const [x, y] = line[index];
      const middle = ([a, b]: Point) => place((a + x) / 2, (b + y) / 2);
      if (index === 1) path += `L${middle(line[0])}`;
      path += `Q${place(x, y)} ${middle(line[index + 1])}`;
    }
    path += `L${place(...line[line.length - 1])}`;
  }
  return path;
}

/** The scale and the place of a photo in the box of its landscape. It covers the box whatever its width and height. */
export function photoFrame({ width, height, spill, zoom, shift, focusY }: {
  width: number; height: number; spill: number; zoom: number;
  /** Sideways, as the picture follows the mouse. */
  shift: number;
  /** Which part stays when the height is cut: 0 the top, 1 the bottom. */
  focusY: number;
}): { scale: number; x: number; y: number } {
  const box = width + 2 * spill;
  const scale = Math.max(height / PHOTO.height, (box + 26) / PHOTO.width) * zoom;
  return {
    scale,
    x: clamp(box / 2 - (PHOTO.width * scale) / 2 + shift, box - PHOTO.width * scale, 0),
    y: -(PHOTO.height * scale - height) * focusY,
  };
}

type Name = { width: number; nameWidth: number; open: number; wide: boolean };

/** The size of a name against its full size. A narrow landscape makes it smaller than asked for. */
export function nameScale({ wanted, width, nameWidth, open, wide }: Name & { wanted: number }): number {
  return Math.max(0.1, Math.min(wanted, (width - mix(16, wide ? 36 : 14, open)) / (nameWidth || 1)));
}

/** The line under a name: as long as the name, or as the landscape once it is open. */
export function underline({ left, width, nameWidth, scale, open, wide }: Name & { left: number; scale: number }): { from: number; to: number } {
  const middle = left + width / 2;
  const half = Math.max(0, mix(Math.min(nameWidth * scale, width - 16) / 2, width / 2 - (wide ? 26 : 14), open));
  return { from: middle - half, to: middle + half };
}

/**
 * On a phone a closed landscape carries its credit and, under it, its standing name. Where the height is too small for both,
 * they move apart and stand side by side: 0 is one column, 1 is two. `longest` is the longest credit and name together.
 */
export function sideBySide(height: number, longest: number): number {
  const above = 26;
  const below = 32;
  const gap = 8;
  return smooth((above + longest + gap + below - height) / gap);
}

/**
 * Whether the longest credit ends above the name of an open landscape on a phone. It always does at the usual size of the text,
 * but not when the browser makes all text larger. The list at the end of the page has the credits as well.
 */
export function creditsFit({ height, credit, name }: { height: number; credit: number; name: number }): boolean {
  const above = 26;
  const below = 34;
  const gap = 8;
  return above + credit + gap + name + below <= height;
}

/** How tall the landscapes are: to the end of the first screen, then low enough for the first place to show under them. */
export function bandHeights({ screen, top, wide }: { screen: number; top: number; wide: boolean }): { start: number; chosen: number } {
  return {
    start: clamp(screen - top, 300, 1000),
    chosen: wide ? clamp(screen * 0.44, 300, 470) : clamp(screen * 0.39, 292, 336),
  };
}

/** The headline at its full size, and the smallest it may become before it takes a second line. */
export const SENTENCE_SIZE = 64;
const SMALLEST_LINE = 30;

/** The size of the sentence beside a computer. `natural` is its width in one line at full size, `room` the width there is. */
export function sentenceSize(natural: number, room: number): { size: number; lines: 1 | 2 } {
  if (natural <= room) return { size: SENTENCE_SIZE, lines: 1 };
  const fitting = (SENTENCE_SIZE * room) / natural;
  if (fitting - 0.5 >= SMALLEST_LINE) return { size: fitting - 0.5, lines: 1 };
  // A tenth of every line stays free, since a line cannot break inside a word.
  return { size: clamp(fitting * 1.8, 26, 40), lines: 2 };
}
