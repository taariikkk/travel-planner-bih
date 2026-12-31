/**
 * A trip as a stone bridge: every day is an arch, every night the pier after it, the water is what was spent and the light
 * is the traveller. Pure geometry in CSS pixels; y grows downwards. No runtime imports: node's test runner loads this file as it is.
 */

type Size = { height: number; deck: number; hump: number; crown: number; bed: number; minSpan: number; maxSpan: number; bank: number; road: number; maxRing: number; maxPier: number };

const WIDE: Size = { height: 306, deck: 46, hump: 16, crown: 88, bed: 236, minSpan: 36, maxSpan: 440, bank: 72, road: 10, maxRing: 12, maxPier: 30 };
/** Phones: lower, and a day is never narrower than a finger, so a long bridge is dragged sideways. */
const COMPACT: Size = { height: 226, deck: 34, hump: 8, crown: 64, bed: 174, minSpan: 108, maxSpan: 250, bank: 30, road: 8, maxRing: 9, maxPier: 20 };

/** From this width of the bridge the wide sizes are used; the same step as the page's own layout. */
export const WIDE_FROM = 720;
/** Under this span an arch has room only for the day of the month. */
export const NARROW_SPAN = 62;

/** The plan is a mark halfway up the piers and not the crown: the arches are the days, so they stay dry however much was spent. */
export const PLAN_SHARE = 0.52;
/** The drawing stops here; how far over the plan the trip really is, the text says. */
export const HIGHEST_WATER = 1.15;

export type Column = { dayNumber: number; x: number; width: number; center: number; left: number; right: number };
/** `night` is the day whose night the pier stands for; the outer two carry the bridge and are nobody's night. */
export type Pier = { center: number; width: number; night: number | null };
export type BridgeLayout = Omit<Size, "minSpan" | "maxSpan" | "maxRing" | "maxPier"> & {
  compact: boolean;
  /** Width of one day. */
  span: number;
  pier: number;
  ring: number;
  rise: number;
  /** Where the arches begin to curve. */
  spring: number;
  start: number;
  length: number;
  /** Width of the whole drawing; more than the page has when the bridge is dragged. */
  total: number;
  columns: Column[];
  piers: Pier[];
  /** The road climbs gently to the middle, as on the old bridges. */
  roadAt(x: number): number;
};

const round = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function bridgeLayout({ width, days, compact }: { width: number; days: number; compact: boolean }): BridgeLayout {
  const { minSpan, maxSpan, maxRing, maxPier, ...size } = compact ? COMPACT : WIDE;
  const count = Math.max(1, days);
  const span = clamp((width - 2 * size.bank) / count, minSpan, maxSpan);
  const length = span * count;
  const total = Math.max(width, length + 2 * size.bank);
  const start = (total - length) / 2;
  const pier = clamp(span * 0.13, 8, maxPier);
  const rise = Math.min(((span - pier) / 2) * 1.06, size.bed - size.crown - 14);
  return {
    ...size, compact, span, length, total, start, pier, rise,
    ring: clamp(span * 0.11, 4.5, maxRing),
    spring: size.crown + rise,
    columns: Array.from({ length: count }, (_, index) => {
      const x = start + index * span;
      return { dayNumber: index + 1, x, width: span, center: x + span / 2, left: x + pier / 2, right: x + span - pier / 2 };
    }),
    piers: Array.from({ length: count + 1 }, (_, index) => ({ center: start + index * span, width: pier, night: index === 0 || index === count ? null : index })),
    roadAt: (x) => round(size.deck - size.hump * Math.sin(Math.PI * clamp((x - start) / length, 0, 1))),
  };
}

/** Control points of half an arch, `grow` outside its opening. Slightly pointed at the crown, like the arches of Konjic and Višegrad. */
function halfArch({ crown, spring, rise }: BridgeLayout, { left, center }: Column, grow: number) {
  const half = center - left + grow;
  return { half, top: crown - grow, shoulder: spring - rise * 0.6, reach: half * 0.46 };
}

/** The curve from spring to spring, without its first "M". */
function curve(layout: BridgeLayout, column: Column, grow: number): string {
  const { half, top, shoulder, reach } = halfArch(layout, column, grow);
  const { center } = column;
  const [left, right] = [center - half, center + half];
  return `${round(left)} ${round(layout.spring)}C${round(left)} ${round(shoulder)} ${round(center - reach)} ${round(top)} ${round(center)} ${round(top)}`
    + `C${round(center + reach)} ${round(top)} ${round(right)} ${round(shoulder)} ${round(right)} ${round(layout.spring)}`;
}

/** The opening from foot to foot. */
export function archLine(layout: BridgeLayout, column: Column, grow = 0): string {
  return `M${round(column.left - grow)} ${layout.bed}L${curve(layout, column, grow)}L${round(column.right + grow)} ${layout.bed}`;
}

/** Only the curved part, where the cut stones are; the line runs through the middle of them. */
export function ringLine(layout: BridgeLayout, column: Column): string {
  return `M${curve(layout, column, layout.ring / 2)}`;
}

const ROAD_STEP = 24;

/** The road over one day, `drop` below its middle. */
export function deckLine(layout: BridgeLayout, { left, right }: Column, drop = 0): string {
  const steps = Math.max(2, Math.ceil((right - left) / ROAD_STEP));
  const points = Array.from({ length: steps + 1 }, (_, index) => {
    const x = left + ((right - left) * index) / steps;
    return `${round(x)} ${round(layout.roadAt(x) + drop)}`;
  });
  return `M${points.join("L")}`;
}

/** The wall of one day: under the road, around its opening. Drawn with `fill-rule: evenodd`. */
export function wallPath(layout: BridgeLayout, column: Column): string {
  return `${deckLine(layout, column)}L${round(column.right)} ${layout.bed}H${round(column.left)}Z${archLine(layout, column)}Z`;
}

const cubic = (a: number, b: number, c: number, d: number, t: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
const SAMPLES = 48;

/** How long the line of the ring is, so its stones can be cut to one size on both sides of the keystone. */
function ringLength(layout: BridgeLayout, column: Column): number {
  const { half, top, shoulder, reach } = halfArch(layout, column, layout.ring / 2);
  let [length, lastX, lastY] = [0, -half, layout.spring];
  for (let index = 1; index <= SAMPLES; index++) {
    const t = index / SAMPLES;
    const x = cubic(-half, -half, -reach, 0, t);
    const y = cubic(layout.spring, shoulder, top, top, t);
    length += Math.hypot(x - lastX, y - lastY);
    [lastX, lastY] = [x, y];
  }
  return 2 * length;
}

const JOINT = 1.4;

/** The ring as a dash pattern with an odd number of stones, so one of them is the keystone. */
export function ringStones(layout: BridgeLayout, column: Column): { count: number; dash: string; offset: number } {
  const length = ringLength(layout, column);
  const stone = clamp(layout.span * 0.09, 6, layout.compact ? 11 : 15);
  const count = Math.max(5, Math.round(length / stone / 2) * 2 + 1);
  return { count, dash: `${round(length / count - JOINT)} ${JOINT}`, offset: round(-JOINT / 2) };
}

/** The last stone of an arch, a little taller than its neighbours; `x` and `y` are its middle. */
export function keystone(layout: BridgeLayout, column: Column): { path: string; x: number; y: number; width: number; height: number } {
  const stone = ringLength(layout, column) / ringStones(layout, column).count;
  const top = layout.crown - layout.ring - Math.min(5, layout.ring * 0.4);
  const foot = layout.crown + 1.5;
  const [wide, narrow] = [stone * 0.66, stone * 0.46];
  const { center } = column;
  return {
    path: `M${round(center - wide)} ${round(top)}H${round(center + wide)}L${round(center + narrow)} ${round(foot)}H${round(center - narrow)}Z`,
    x: round(center), y: round((top + foot) / 2), width: round(wide * 2), height: round(foot - top),
  };
}

// Close to the plan the eye cannot tell which side of it the water is on, so it keeps clear of it on both.
const JUST_UNDER = 0.97;
const JUST_OVER = 1.04;
/** The first expense wets the bed, also beside a plan it is nothing to. */
const FILM = 0.015;

/** How high the water stands: 0 dry, 1 exactly the plan. Dry without a plan. */
export function waterShare(plannedKm: number | null, totalKm: number): number {
  if (plannedKm === null || plannedKm <= 0 || totalKm <= 0) return 0;
  if (totalKm === plannedKm) return 1;
  const share = totalKm / plannedKm;
  return share < 1 ? clamp(share, FILM, JUST_UNDER) : clamp(share, JUST_OVER, HIGHEST_WATER);
}

/** Where the surface is for a share of the plan: 0 an empty bed, 1 exactly the plan; `null`, without a plan, is dry too. */
export function waterLevel(layout: BridgeLayout, share: number | null): number {
  return round(layout.bed - clamp(share ?? 0, 0, HIGHEST_WATER) * PLAN_SHARE * (layout.bed - layout.crown));
}

/** Water that arrives a little too high, falls back and settles; `t` is the share of the time that has passed. */
export function slosh(t: number): number {
  return t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * (Math.cos(10 * t) + 0.62 * Math.sin(10 * t));
}

/** Before the trip `daysUntil` it, on the way the day and how much of it has passed (0 to 1). */
export type Traveller = { daysUntil: number } | { currentDay: number; dayShare: number };

/** The farthest departure the bank shows; anything later waits at its very edge. */
const FARTHEST_DAYS = 60;

/** Waits on the near bank, closer every day, and crosses today's arch with the hours. Null without dates. */
export function travellerX(layout: BridgeLayout, traveller: Traveller | null): number | null {
  if (!traveller) return null;
  if ("currentDay" in traveller) return round(layout.start + (traveller.currentDay - 1 + clamp(traveller.dayShare, 0, 1)) * layout.span);
  const arrived = layout.start - layout.pier / 2 - 6;
  const bank = Math.max(0, arrived - 10);
  // On a logarithmic scale, so the last week covers half of the way.
  const away = clamp(Math.log2(1 + traveller.daysUntil) / Math.log2(1 + FARTHEST_DAYS), 0, 1);
  return round(arrived - bank * away);
}

/** The day under a point, for sliding over the arches. */
export function dayAt(layout: BridgeLayout, x: number): number {
  return clamp(Math.floor((x - layout.start) / layout.span) + 1, 1, layout.columns.length);
}
