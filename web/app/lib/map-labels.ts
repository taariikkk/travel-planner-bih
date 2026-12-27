// Where the names of places stand on a small map of the country. No runtime imports: node's test runner loads this file.

export type MapPin = { id: string; name: string; x: number; y: number };
export type LabelSide = "right" | "left" | "top" | "bottom";
/** The edges of the drawing and the size of its letters, all in the units of the drawing. */
export type LabelMap = { left: number; top: number; right: number; bottom: number; size: number };
type Box = { left: number; top: number; right: number; bottom: number };

/** An average letter of the body font, as a share of its size. */
const LETTER = 0.54;
/** From the middle of a dot to its name. */
export const LABEL_GAP = 28;
/** A name keeps clear of a dot this big. */
const DOT = 14;

/** The room that a name takes on one side of its place. */
export function labelBox({ name, x, y }: MapPin, side: LabelSide, { size }: LabelMap): Box {
  const width = name.length * size * LETTER;
  if (side === "right") return { left: x + LABEL_GAP, right: x + LABEL_GAP + width, top: y - size / 2, bottom: y + size / 2 };
  if (side === "left") return { left: x - LABEL_GAP - width, right: x - LABEL_GAP, top: y - size / 2, bottom: y + size / 2 };
  const middle = side === "top" ? y - LABEL_GAP - size / 2 : y + LABEL_GAP + size / 2;
  return { left: x - width / 2, right: x + width / 2, top: middle - size / 2, bottom: middle + size / 2 };
}

const meet = (one: Box, other: Box) => one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom;
const around = ({ x, y }: MapPin): Box => ({ left: x - DOT, right: x + DOT, top: y - DOT, bottom: y + DOT });

/** A side for every name, or null where it would lie on something. The first places in the list choose first. */
export function placeLabels(pins: readonly MapPin[], map: LabelMap): (LabelSide | null)[] {
  const taken: Box[] = [];
  return pins.map((pin) => {
    const side = (["right", "left", "top", "bottom"] as const).find((candidate) => {
      const box = labelBox(pin, candidate, map);
      return box.left >= map.left && box.right <= map.right && box.top >= map.top && box.bottom <= map.bottom
        && !taken.some((other) => meet(box, other)) && !pins.some((other) => other !== pin && meet(box, around(other)));
    });
    if (side) taken.push(labelBox(pin, side, map));
    return side ?? null;
  });
}

/** The place closest to a point, within `reach`. Dots can lie so close that the one on top is not the one that was meant. */
export function nearestPin<T extends MapPin>(pins: readonly T[], x: number, y: number, reach: number): T | null {
  let found: T | null = null;
  let best = reach;
  for (const pin of pins) {
    const distance = Math.hypot(pin.x - x, pin.y - y);
    if (distance > best) continue;
    best = distance;
    found = pin;
  }
  return found;
}
