// The ribbons of /recommendations: from the line under every landscape the open place answers, down along the photo of that
// place. The photo and its bank are here as well, because the ribbons follow them. The last part is about a phone, where the
// ribbons lie on top of the photo. Numbers are CSS pixels. y is measured from where the landscapes end: above it are their
// names, below it the places.
// No runtime imports here: node's test runner loads this file as it is.

export type Point = readonly [x: number, y: number];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const smooth = (value: number) => { const share = clamp(value, 0, 1); return share * share * (3 - 2 * share); };

/** How wide a ribbon is, the night between two of them, and the night between the nearest one and the photo. */
export const RIBBON = 10;
const GAP = 7;
const SHORE = 13;
const PITCH = RIBBON + GAP;

/** Where the line under the name of a landscape lies, and how far from the banks it ends once the landscape is open. */
export const LINE_Y = -24;
const LINE_INSET = 26;

export type Bed = {
  width: number;
  /** The left edge of the photo, its top, its height and the round corner between them. */
  bank: number; top: number; height: number; rx: number; ry: number;
};

export function riverbed(width: number, height: number): Bed {
  return { width, height, bank: clamp(width * 0.4167, 420, 740), top: 84, rx: clamp(width * 0.235, 220, 400), ry: clamp(height * 0.255, 170, 240) };
}

/** From the photo to the middle of a ribbon. Lane 0 is the nearest one. */
export const laneOffset = (lane: number) => SHORE + RIBBON / 2 + lane * PITCH;

/** The night between the list and the photo, for this many ribbons. It opens smoothly while a ribbon arrives. */
export function bedWidth(lanes: number): number {
  const any = Math.min(1, lanes);
  return SHORE * (1 + any) + lanes * PITCH - any * GAP;
}

export type Water = { ripple: number; time: number };
export const CALM: Water = { ripple: 0, time: 0 };

/** One slow bend for the ribbons, the photo and the list, so that their banks stay parallel. */
export function drift(y: number, { top, ry }: Bed, { ripple, time }: Water): number {
  const share = smooth((y - top + 30) / (ry + 60));
  return share * (13 * Math.sin(y / 185 + 3.97) + 4 * Math.sin(y / 88 + 3.22) + ripple * Math.sin(y / 58 - time * 6.5));
}

function afloat([x, y]: Point, bed: Bed, water: Water): Point {
  const swell = smooth((y + 6) / 60) * (5 * Math.sin(x / 165 + 0.8) + 0.45 * water.ripple * Math.sin(x / 80 + water.time * 6.5));
  return [x + drift(y, bed, water), y + swell];
}

/** A way for a ribbon: the place and the direction after `s` pixels. s = 0 where its round corner begins. */
type Way = (s: number) => readonly [x: number, y: number, dx: number, dy: number];

/** Beside the photo: along its top edge, round the corner and down the bank. */
function alongPhoto({ bank, top, rx, ry }: Bed, offset: number): Way {
  const turn = (Math.PI / 4) * (rx + ry);
  return (s) => {
    if (s <= 0) return [bank + rx - s, top - offset, -1, 0];
    if (s >= turn) return [bank - offset, top + ry + s - turn, 0, 1];
    const angle = (s / turn) * (Math.PI / 2);
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const out = Math.hypot(sin / rx, cos / ry);
    const speed = Math.hypot(rx * cos, ry * sin);
    return [bank + rx - rx * sin - (sin / rx / out) * offset, top + ry - ry * cos - (cos / ry / out) * offset, (-rx * cos) / speed, (ry * sin) / speed];
  };
}

/** Over the list, for those that come from the left: level, a quarter turn, and down. The corners have one common centre. */
const TURN = 104;
function overList({ bank, top }: Bed, offset: number, rank: number): Way {
  const radius = TURN + rank * PITCH;
  const x = bank - offset;
  const y = top - laneOffset(rank);
  return (s) => {
    if (s <= 0) return [x - radius + s, y, 1, 0];
    const angle = Math.min(s / radius, Math.PI / 2);
    return [x - radius + radius * Math.sin(angle), y + radius - radius * Math.cos(angle) + Math.max(0, s - (radius * Math.PI) / 2), Math.cos(angle), Math.sin(angle)];
  };
}

const STEP = 14;
/** The tightest bend of a ribbon that has room, and of one that has not. */
const WIDE_BEND = 110;
const LEAST_BEND = 66;
/** How far below the line of the next landscape a ribbon passes, from middle to middle. */
const CLEAR = RIBBON + 9;

/** The tightest radius of a cubic curve. */
function tightest([[ax, ay], [bx, by], [cx, cy], [dx, dy]]: Cubic): number {
  let most = 0;
  for (let t = 0; t <= 1; t += 0.1) {
    const u = 1 - t;
    const x1 = 3 * u * u * (bx - ax) + 6 * u * t * (cx - bx) + 3 * t * t * (dx - cx);
    const y1 = 3 * u * u * (by - ay) + 6 * u * t * (cy - by) + 3 * t * t * (dy - cy);
    const x2 = 6 * u * (cx - 2 * bx + ax) + 6 * t * (dx - 2 * cx + bx);
    const y2 = 6 * u * (cy - 2 * by + ay) + 6 * t * (dy - 2 * cy + by);
    most = Math.max(most, Math.abs(x1 * y2 - y1 * x2) / (Math.hypot(x1, y1) ** 3 || 1));
  }
  return 1 / (most || 1e-6);
}

type Cubic = readonly [Point, Point, Point, Point];
const onCubic = ([a, b, c, d]: Cubic, t: number): Point => {
  const u = 1 - t;
  const at = (axis: 0 | 1) => u * u * u * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t * t * t * d[axis];
  return [at(0), at(1)];
};

/** How far a curve has gone down when it reaches `x`. */
function depthAt(curve: Cubic, towards: 1 | -1, x: number): number {
  let low = 0;
  let high = 1;
  for (let round = 0; round < 8; round += 1) {
    const middle = (low + high) / 2;
    if (towards * (onCubic(curve, middle)[0] - x) < 0) low = middle;
    else high = middle;
  }
  return onCubic(curve, high)[1] - curve[0][1];
}

type Join = {
  end: Point; towards: 1 | -1; way: Way;
  /** Where on the way to begin looking. */
  from: number;
  bottom: number;
  /** Where the line of the next landscape begins, and how far down the ribbon has to be there. */
  under: number; clear: number;
};

/**
 * From the end of a line, level, in one calm curve into a way: at the first place where its bends are wide enough. The
 * sooner it joins, the steeper it goes down, so a line that is close ahead makes it join sooner.
 */
function join({ end, towards, way, from, bottom, under, clear }: Join): Point[] {
  const curve = (s: number): Cubic => {
    const [x, y, dx, dy] = way(s);
    const reach = 0.55 * (Math.abs((x - end[0]) * dx) + Math.abs((y - end[1]) * dy));
    return [end, [end[0] + 0.55 * (x - end[0]), end[1]], [x - dx * reach, y - dy * reach], [x, y]];
  };
  const ahead = (s: number) => towards * (way(s)[0] - end[0]) >= 20;
  const wide = (s: number, radius: number) => ahead(s) && tightest(curve(s)) >= radius;
  /** The first place where `good` holds, between two steps as well, so that it moves smoothly while the landscapes do. */
  const first = (good: (s: number) => boolean): number | null => {
    for (let at = from; way(at)[1] < bottom; at += STEP) {
      if (!good(at)) continue;
      let low = at - STEP;
      let high = at;
      for (let round = 0; round < 6; round += 1) {
        const middle = (low + high) / 2;
        if (good(middle)) high = middle;
        else low = middle;
      }
      return high;
    }
    return null;
  };

  const calm = first((s) => wide(s, WIDE_BEND));
  const least = first((s) => wide(s, LEAST_BEND));
  let at = calm ?? least ?? first(ahead) ?? from;
  if (clear > 0 && least !== null && least < at) {
    const late = first((s) => s > least && depthAt(curve(s), towards, under) < clear);
    if (late !== null) at = Math.min(at, late);
  }

  const chosen = curve(at);
  const points = Array.from({ length: 17 }, (_, step) => onCubic(chosen, step / 16));
  for (let s = at + STEP; ; s += STEP) {
    const [x, y] = way(s);
    points.push([x, y]);
    if (y >= bottom) return points;
  }
}

/** From the end of a line in one quarter turn straight down at `x`. */
function dropAt(end: Point, x: number, depth: number, bottom: number): Point[] {
  const points: Point[] = [];
  for (let step = 0; step <= 12; step += 1) {
    const angle = (step / 12) * (Math.PI / 2);
    points.push([end[0] + (x - end[0]) * Math.sin(angle), end[1] + depth * (1 - Math.cos(angle))]);
  }
  for (let y = end[1] + depth + STEP; ; y += STEP) {
    points.push([x, y]);
    if (y >= bottom) return points;
  }
}

/** The points of a line at `count` equal steps along it. */
function evenly(points: readonly Point[], count: number): Point[] {
  const along = [0];
  for (let index = 1; index < points.length; index += 1) {
    along.push(along[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
  }
  let index = 1;
  return Array.from({ length: count + 1 }, (_, step): Point => {
    const at = (step / count) * along[along.length - 1];
    while (index < points.length - 1 && along[index] < at) index += 1;
    const share = clamp((at - along[index - 1]) / (along[index] - along[index - 1] || 1), 0, 1);
    return [mix(points[index - 1][0], points[index][0], share), mix(points[index - 1][1], points[index][1], share)];
  });
}

/** A line between two others, so that one becomes the other without a jump. */
function between(one: readonly Point[], other: readonly Point[], share: number): Point[] {
  const count = Math.max(one.length, other.length);
  const to = evenly(other, count);
  return evenly(one, count).map(([x, y], index): Point => [mix(x, to[index][0], share), mix(y, to[index][1], share)]);
}

/** The photo from its right end along the top, round the corner and down its bank. */
export function photoOutline(bed: Bed, water: Water): Point[] {
  const way = alongPhoto(bed, 0);
  const points: Point[] = [];
  for (let s = -(bed.width + 80 - bed.bank - bed.rx); ; s += STEP * 1.5) {
    const [x, y] = way(s);
    points.push(afloat([x, y], bed, water));
    if (y > bed.top + bed.height + STEP) return points;
  }
}

/** Where the list ends at a height. The first row makes way for ribbons that come from the left; `cornered` is how far it has. */
export function listShore(y: number, lanes: number, cornered: number, bed: Bed, water: Water): number {
  const straight = bed.bank - bedWidth(lanes);
  const centre = bed.top - laneOffset(0) + TURN;
  if (cornered <= 0 || y >= centre) return straight + drift(y, bed, water);
  const radius = TURN - RIBBON / 2 - SHORE;
  const round = bed.bank - laneOffset(Math.max(0, lanes - 1)) - TURN + Math.sqrt(Math.max(0, radius * radius - (centre - y) ** 2));
  return mix(straight, Math.min(straight, round), Math.min(1, cornered)) + drift(y, bed, water);
}

/** How a landscape reaches its place: straight down under itself, or from one side. */
export type Course = {
  strip: number;
  /** Counted from the photo, and from the left: the order of the landscapes, so that ribbons never cross. */
  lane: number; rank: number;
  from: "above" | "left" | "right";
};

/** The courses for the landscapes that the open place answers. `edges` is where the landscapes will stand. */
export function ribbonCourses({ hits, edges, bed }: { hits: readonly number[]; edges: readonly number[]; bed: Bed }): Course[] {
  return hits.map((strip, rank) => {
    const lane = hits.length - 1 - rank;
    const x = bed.bank - laneOffset(lane);
    const left = edges[strip] + LINE_INSET;
    const right = edges[strip + 1] - LINE_INSET;
    const above = Math.min(x - left, right - x) >= Math.min(40, 0.3 * (right - left));
    return { strip, lane, rank, from: above ? "above" : (left + right) / 2 > x ? "right" : "left" };
  });
}

/** One line of a ribbon. `under` is how much of it lies under the name before anything flows. */
export type Run = { points: Point[]; under: number };

type Ribbon = {
  course: Pick<Course, "lane" | "rank" | "from">;
  /** The ends of the line under the name, now. */
  left: number; right: number;
  /** How open the next landscape on the way is. Its line is close, so the ribbon goes down a little sooner. */
  crowd: number;
  /** From 0, only the line under the name, to 1, all the way to the bottom. */
  flow: number;
  bed: Bed; water: Water;
};

/** At the start of the flow the end of the line only bends down. */
const BEND_SHARE = 0.16;
const POUR = 74;

/** The whole way of a ribbon in one line, or in two when both halves of its line pour down in the middle. */
export function ribbon({ course, left, right, crowd, flow, bed, water }: Ribbon): Run[] {
  const { from } = course;
  const x = bed.bank - laneOffset(course.lane);
  const bottom = bed.top + bed.height + STEP;
  const bent = smooth(flow / BEND_SHARE);

  if (from === "above") {
    // The line sags in the middle, and both halves run off there.
    const half = (start: number, towards: 1 | -1, end: number): Run => {
      const room = Math.max(0, towards * (x - start));
      const turn = Math.min(POUR, room);
      const curve = dropAt([x - towards * turn, LINE_Y], x, turn * bent, end);
      return { points: [[start, LINE_Y] as Point, ...curve].map((point) => afloat(point, bed, water)), under: room };
    };
    return [half(left, 1, bottom), half(right, -1, LINE_Y + 2 * POUR)];
  }

  const towards = from === "left" ? 1 : -1;
  const [start, stop] = from === "left" ? [left, right] : [right, left];
  const line = Math.abs(stop - start);
  const lane = towards * (x - start);
  // It leaves its line early enough for a round turn into the lane, and for passing under the next line.
  const leave = Math.max(clamp(lane - LEAST_BEND, 0, 20), Math.min(line - 46 * crowd, lane - 96));
  const end: Point = [start + towards * leave, LINE_Y];
  const distance = Math.abs(lane - leave);
  const near = () => dropAt(end, x, clamp(distance, 24, 150), bottom);
  const far = () => join({
    end, towards, bottom,
    way: from === "left" ? overList(bed, laneOffset(course.lane), course.rank) : alongPhoto(bed, laneOffset(course.lane)),
    from: from === "left" ? -distance : -Math.max(0, end[0] - bed.bank - bed.rx),
    under: stop + towards * 2 * LINE_INSET, clear: CLEAR * crowd,
  });
  const share = smooth((distance - 170) / 60);
  const curve = share <= 0 ? near() : share >= 1 ? far() : between(near(), far(), share);

  let along = 0;
  let before: Point = [start, LINE_Y];
  const points = [before, ...curve].map((point): Point => {
    along += Math.hypot(point[0] - before[0], point[1] - before[1]);
    before = point;
    // While it bends it is still partly the straight line it was.
    return afloat([mix(start + towards * along, point[0], bent), mix(LINE_Y, point[1], bent)], bed, water);
  });
  return [{ points, under: line }];
}

/** The beginning of a line, `length` pixels of it. */
function upTo(points: readonly Point[], length: number): Point[] {
  const seen: Point[] = [points[0]];
  let left = length;
  for (let index = 1; index < points.length; index += 1) {
    const [from, to] = [points[index - 1], points[index]];
    const step = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (step >= left) {
      const share = left / (step || 1);
      seen.push(share === 1 ? to : [mix(from[0], to[0], share), mix(from[1], to[1], share)]);
      return seen;
    }
    seen.push(to);
    left -= step;
  }
  return seen;
}

/** What is there to see: first the line under the name, `share` of it, and then the way down. Two halves run off together. */
export function seenRuns(runs: readonly Run[], share: number, flow: number): Point[][] {
  const lengths = runs.map(({ points }) => points.reduce((sum, [x, y], index) => (index ? sum + Math.hypot(x - points[index - 1][0], y - points[index - 1][1]) : 0), 0));
  const down = flow * Math.max(...runs.map(({ under }, index) => lengths[index] - under));
  return runs.map(({ points, under }, index) => (share * under + down >= lengths[index] ? [...points] : upTo(points, share * under + down)));
}

/* ---------- A phone ---------- */

/** Everything is a little smaller there, and the photo is as wide as the page. */
export const PHONE_RIBBON = 8;
const PHONE_GAP = 5;
const PHONE_SHORE = 9;
const PHONE_PITCH = PHONE_RIBBON + PHONE_GAP;
export const PHONE_LINE_Y = -20;
const PHONE_BEND = 60;

/** From the top of the photo to the middle of a ribbon. */
export const phoneLane = (lane: number) => PHONE_SHORE + PHONE_RIBBON / 2 + lane * PHONE_PITCH;

/** The night above the photo of an open place, for this many ribbons. Those of the first one come down from the names, which takes more room. */
export function phoneLead({ first, lanes }: { first: boolean; lanes: number }): number {
  return first ? Math.max(74, phoneLane(lanes - 1) + 35) : 2 * PHONE_SHORE + Math.max(1, lanes) * PHONE_PITCH - PHONE_GAP + 6;
}

/** From the line under a name on to the left or to the right, or in from the edge of the page. */
export type PhoneCourse = Omit<Course, "from"> & { from: "leftwards" | "rightwards" | "edge" };

/**
 * The ribbons of the first place come from the names above it, those of any other one from the right edge. They flow to the
 * left. One that is alone and comes from the left half of the page would be off the page at once, so it flows to the right.
 * `edges` is where the landscapes will stand, before they are swiped.
 */
export function phoneCourses({ hits, first, edges, width }: { hits: readonly number[]; first: boolean; edges: readonly number[]; width: number }): PhoneCourse[] {
  const alone = hits.length === 1 && (edges[hits[0]] + edges[hits[0] + 1]) / 2 < width / 2;
  const from = !first ? "edge" : alone ? "rightwards" : "leftwards";
  return hits.map((strip, rank) => ({ strip, lane: hits.length - 1 - rank, rank, from }));
}

/** `bank` is the top edge of the photo. A ribbon flows to the left (`towards` -1) or to the right, as far as `until`. */
type Lying = { lane: number; bank: (x: number) => number; towards: 1 | -1; until: number };

/** A ribbon that lies on top of the photo. Beside a place further down that is all of it. */
export function phoneStream({ lane, bank, towards, from, until }: Lying & { from: number }): Point[] {
  const points: Point[] = [];
  for (let x = from; ; x += towards * STEP) {
    points.push([x, bank(x) - phoneLane(lane)]);
    if (towards * (x - until) >= 0) return points;
  }
}

/** Two bends as round as each other, one after the other. */
const twoBends = (share: number) => (share < 0.5 ? 2 * share * share : 1 - 2 * (1 - share) ** 2);

/**
 * The ribbon of the first place on a phone, right under the landscapes: along the line under a name, down in two round bends,
 * and on along the photo. `crowd` is how open the next landscape on that side is: its line is close, so the ribbon goes down a
 * little sooner.
 */
export function phoneRibbon({ lane, left, right, towards, crowd, flow, bank, until }: Lying & Pick<Ribbon, "left" | "right" | "crowd" | "flow">): Run {
  const under = right - left;
  const start = towards < 0 ? right : left;
  const leave = start + towards * Math.max(0, under - 30 * crowd);
  const deep = bank(leave + towards * 100) - phoneLane(lane) - PHONE_LINE_Y;
  const reach = Math.sqrt(4 * PHONE_BEND * Math.max(0, deep));
  const down = Array.from({ length: 16 }, (_, step): Point => {
    const share = (step + 1) / 16;
    const x = leave + towards * reach * share;
    return [x, mix(PHONE_LINE_Y, bank(x) - phoneLane(lane), twoBends(share))];
  });
  const on = phoneStream({ lane, bank, towards, from: leave + towards * (reach + STEP), until });
  // While it bends it is still partly the straight line it was.
  const bent = smooth(flow / BEND_SHARE);
  const points = [[start, PHONE_LINE_Y], [leave, PHONE_LINE_Y], ...down, ...on].map(([x, y]): Point => [x, mix(PHONE_LINE_Y, y, bent)]);
  return { points, under };
}
