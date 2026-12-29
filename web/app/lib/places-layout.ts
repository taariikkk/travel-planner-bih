// The places on /recommendations: how tall their rows are, the outline of their pictures, the size of their names. Beside a
// computer the open row has words instead of a picture, since its photo fills the other side of the page. On a phone its
// picture grows into that photo, and the words stand under it.
// Numbers are CSS pixels. No runtime imports here: node's test runner loads this file as it is.

export type Point = readonly [x: number, y: number];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const smooth = (value: number) => { const share = clamp(value, 0, 1); return share * share * (3 - 2 * share); };

/** The list begins this far under the top of the photo. */
export const LIST_INSET = 6;
/** How far a picture reaches past its row above and below, for the waves between two rows. */
export const PICTURE_SPILL = 10;
/** Above the name of an open place, and under its button. */
const ABOVE = 12;
const BELOW = 20;
/** What a row under the mouse grows by, as a share of its height. */
const GROWS = 0.34;

export type PlacesSize = {
  /** The photo, and the list beside it. */
  height: number;
  /** A closed row. */
  closed: number;
  /** The letters of an open name and of a closed one, before a narrow room makes them smaller. */
  name: number; small: number;
};

export function placesSize({ width, screen }: { width: number; screen: number }): PlacesSize {
  const height = clamp(screen * 0.93, 700, 960);
  return { height, closed: clamp(height * 0.134, 88, 124), name: clamp(width * 0.0722, 72, 124), small: clamp(width * 0.0292, 32, 48) };
}

/** Where the words of an open place begin, under its name. */
export const wordsTop = (size: PlacesSize, nameHeight: number) => ABOVE + nameHeight + (size.height < 760 ? 14 : 22);

/** How tall an open row has to be for its words. */
export const neededHeight = ({ size, nameHeight, words }: { size: PlacesSize; nameHeight: number; words: number }) => wordsTop(size, nameHeight) + words + BELOW;

type Rows = Pick<PlacesSize, "height" | "closed"> & {
  count: number; open: number;
  /** The row under the mouse or the keyboard. */
  near: number | null;
  /** What the open row needs for its words. The photo grows with it. */
  needed: number;
};

/** The heights of the rows. Together they are as tall as the photo, whichever of them is open. */
export function rowHeights({ height, closed, count, open, near, needed }: Rows): number[] {
  const rest = Math.max(needed, height - LIST_INSET - (count - 1) * closed);
  const extra = near === null || near === open ? 0 : clamp(GROWS * closed, 0, rest - needed);
  return Array.from({ length: count }, (_, row) => (row === open ? rest - extra : row === near ? closed + extra : closed));
}

/** Between two letters of a name, in em. The small ones of a closed name need more air. */
export const nameSpacing = (open: number) => mix(-0.022, -0.045, open);

type Name = Pick<PlacesSize, "name" | "small"> & {
  /** How wide it is in the size of an open name, and how many letters it has. */
  natural: number; letters: number;
  room: number;
};

/** How large a name is, open and closed, against `name`, and how wide the closed one is. */
export function nameScales({ name, small, natural, letters, room }: Name): { open: number; closed: number; width: number } {
  const open = Math.min(1, room / (natural || 1));
  const apart = natural + letters * name * (nameSpacing(0) - nameSpacing(1));
  const closed = Math.min(small / name, open, room / (apart || 1));
  return { open, closed, width: apart * closed };
}

/** From a closed name to the tags under it. */
export const TAGS_GAP = 10;

/** Where the name stands in its row: in the middle with the tags under it, and at the top once the row is open. */
export function nameTop({ height, small, tags, open }: { height: number; small: number; tags: number; open: number }): number {
  // A line of tags is taller than its letters.
  return mix((height - small - TAGS_GAP - tags + 1) / 2, ABOVE, smooth(open));
}

/** The line between two rows. `slot` 1.5 is a row on its way from the second place to the third. */
const ripple = (slot: number, x: number) => 5 * Math.sin(x / 96 + slot * 1.9) + 2 * Math.sin(x / 41 + slot * 2.7);

type Row = {
  slot: number; y: number; height: number;
  /** From 0, a picture, to 1, only words. */
  open: number;
  /** Where the list ends at a height. */
  shore: (y: number) => number;
};

/** The sides of a row's picture, clockwise from the top. It leaves to the right while the row opens; null once it is gone. */
export function rowOutline({ slot, y, height, open, shore }: Row): Point[][] | null {
  const retreat = smooth(open * 1.3) * 1.02;
  if (retreat > 1.019) return null;
  const right = Array.from({ length: 9 }, (_, step) => shore(y + (step / 8) * height));
  const left = right.map((end, step) => {
    const wave = 12 * Math.min(1, retreat * 8) * Math.sin((y + (step / 8) * height) / 34);
    return Math.min(end, mix(-6, end + 8, retreat) + wave);
  });
  const level = (from: number, to: number, of: number, top: number) => Array.from({ length: 19 }, (_, step): Point => {
    const x = mix(from, to, step / 18);
    return [x, PICTURE_SPILL + top + ripple(of, x)];
  });
  const upper = level(left[0], right[0], slot, 0);
  const lower = level(right[8], left[8], slot + 1, height);
  const side = (line: readonly number[], from: Point, to: Point): Point[] => [from, ...line.slice(1, -1).map((x, index): Point => [x, PICTURE_SPILL + ((index + 1) / 8) * height]), to];
  return [upper, side(right, upper[18], lower[0]), lower, side(left, upper[0], lower[18]).reverse()];
}

/** Where the picture begins in its row: with the best part in the middle, as far as the picture reaches. */
export function pictureTop({ picture, height, focusY }: { picture: number; height: number; focusY: number }): number {
  return clamp(height / 2 + PICTURE_SPILL - picture * focusY, Math.min(0, height + 2 * PICTURE_SPILL - picture), 0);
}

/** From the credit of a row to the ribbons, and at least so much from the words before it. */
export const CREDIT_RIGHT = 16;
const CREDIT_GAP = 16;

type Credited = {
  /** How far the row reaches at the height of the name, and at the height of the tags. */
  across: { up: number; low: number };
  gutter: number; name: number; tags: number; credit: number;
};

/**
 * The credit of a row stands at the right end of the line with the tags, or `up` beside the name where the tags leave it no room
 * and the name leaves it more. It breaks into more lines when it is longer than its `room`.
 */
export function creditSpot({ across, gutter, name, tags, credit }: Credited): { up: boolean; room: number } {
  const taken = gutter + CREDIT_GAP + CREDIT_RIGHT;
  const rooms = { up: across.up - name - taken, low: across.low - tags - taken };
  const up = credit > rooms.low && rooms.up > rooms.low;
  return { up, room: up ? rooms.up : rooms.low };
}

/** A new large photo comes over the one before like water, from the left. Null once it covers everything. */
export function wipeOutline({ share, width, height, time }: { share: number; width: number; height: number; time: number }): Point[][] | null {
  if (share > 0.999) return null;
  const at = mix(-90, width + 90, share);
  const front: Point[] = [];
  for (let y = -10; y <= height + 24; y += 24) front.push([at + 24 * Math.sin(y / 96 + 1) + 9 * Math.sin(y / 41 - time * 5), y]);
  return [[[-140, -10], front[0]], front, [front[front.length - 1], [-140, height + 24]]];
}

/* ---------- A phone ---------- */

export type PhoneSize = {
  /** The photo of the open place, and a closed row. */
  photo: number; closed: number;
  /** The letters of an open name and of a closed one. */
  name: number; small: number;
};

/** A phone that lies on its side is too low for a whole photo, so there it takes no more than most of the screen. */
export function phoneSize({ width, screen }: { width: number; screen: number }): PhoneSize {
  return { photo: Math.min(clamp(width * 1.02, 320, 430), Math.max(220, screen * 0.8)), closed: 96, name: 72, small: 34 };
}

/** Where the name and the words of an open place begin, and how tall it is with them. `lead` is the night above its photo. */
export function phonePlace({ size, lead, nameHeight, words }: { size: PhoneSize; lead: number; nameHeight: number; words: number }): { name: number; words: number; height: number } {
  const name = lead + size.photo + 22;
  const under = name + nameHeight + 16;
  return { name, words: under, height: under + words + 40 };
}

/** The top edge of a photo, which the ribbons above it follow, and the line between two rows. */
export const phoneWave = (slot: number, x: number) => 4.5 * Math.sin(x / 58 + slot * 1.9) + 2 * Math.sin(x / 41 + slot * 2.7);

/** The sides of a picture that is as wide as the page, clockwise from the top. The foot of an open one is its own. */
export function phoneOutline({ slot, width, height, open }: { slot: number; width: number; height: number; open: number }): Point[][] {
  const across = Array.from({ length: 25 }, (_, step) => mix(-6, width + 6, step / 24));
  const upper = across.map((x): Point => [x, PICTURE_SPILL + phoneWave(slot, x)]);
  const lower = across.map((x): Point => [x, PICTURE_SPILL + height + mix(phoneWave(slot + 1, x), 5 * Math.sin(x / 70), open)]).reverse();
  return [upper, [upper[24], lower[0]], lower, [lower[24], upper[0]]];
}

type PhonePicture = {
  width: number;
  /** The height of the whole photo once it is open, and of what is seen of it now. */
  full: number; height: number;
  /** Width against height, as the photo was taken. */
  aspect: number;
  focusY: number;
  open: number;
};

/** A photo is laid out as large as an open place needs it, so that a row only scales it. It covers its frame at any time. */
export function phonePicture({ width, full, height, aspect, focusY, open }: PhonePicture): { size: { width: number; height: number }; scale: number; x: number; y: number } {
  const large = Math.max(width, (full + 2 * PICTURE_SPILL) * aspect);
  // A row shows the photo as wide as the page, and a very wide one as if it were 3:2.
  const small = Math.min(large, Math.max(width, (width / 1.5) * aspect));
  const scale = mix(small / large, 1, open);
  const size = { width: large, height: large / aspect };
  return { size, scale, x: (width - large * scale) / 2, y: pictureTop({ picture: size.height * scale, height, focusY }) };
}
