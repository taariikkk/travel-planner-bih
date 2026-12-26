// What the map of a day shows: which numbers share a pin, what the camera takes in and how each way is drawn.
// No runtime imports: node's test runner loads this file as it is.
import type { ItineraryItem, RouteLeg } from "./api";
import type { DayLeg, DaySchedule, LegMode } from "./day-schedule";

type Point = { latitude: number; longitude: number };

/** One place of the day, or a hotel at one of its ends, which has no number. Free items are not on the map. */
export type MapStop = Point & { id: string; number: number | null; name: string };

type Stay = Point & { id: string; name: string };

/** A hotel on the map. The id names the day too: a choice must not go on to the same hotel on the next one. */
export const stayStopId = (end: "from" | "to", dayNumber: number) => `stay-${end}-${dayNumber}`;

/** The stops of a day in order: the hotel it leaves, its places, and the hotel after it. The items are in order already. */
export function mapStops({ dayNumber, items }: { dayNumber: number; items: readonly ItineraryItem[] }, { from, to }: { from: Stay | null; to: Stay | null }): MapStop[] {
  const places = items.flatMap(({ id, place }) => (place ? { id, place } : []))
    .map(({ id, place: { name, latitude, longitude } }, index): MapStop => ({ id, number: index + 1, name, latitude, longitude }));
  const stay = (end: "from" | "to", { name, latitude, longitude }: Stay): MapStop => ({ id: stayStopId(end, dayNumber), number: null, name, latitude, longitude });
  const leaves = from !== null && (places.length > 0 || (to !== null && to.id !== from.id));
  return [...(leaves ? [stay("from", from)] : []), ...places, ...(to ? [stay("to", to)] : [])];
}

/* ---------- Where the map stands ---------- */

/** Beside the list, docked under it, beside it on a phone held sideways, or over the whole screen. */
export type MapLayout = "side" | "dock" | "low" | "full";

/** The first one that matches is the layout; "full" is for all the rest. */
const LAYOUTS = [
  ["side", "(min-width: 960px)"],
  ["low", "(max-height: 500px) and (orientation: landscape)"],
  ["dock", "(min-width: 600px) and (min-height: 700px)"],
] as const satisfies readonly (readonly [MapLayout, string])[];

export const MAP_LAYOUT_QUERIES: readonly string[] = LAYOUTS.map(([, query]) => query);

/** Takes the answers to media queries and not a window size, which changes while a phone is pinched. */
export function mapLayout(matches: (query: string) => boolean): MapLayout {
  return LAYOUTS.find(([, query]) => matches(query))?.[0] ?? "full";
}

/* ---------- Pins ---------- */

export type PinGroup = {
  ids: string[];
  /** The numbers of its places. Empty when only hotels stand here. */
  label: string;
  /** A night is spent here. */
  bed: boolean;
  x: number;
  y: number;
  /** One place several times: zooming in will never take its stops apart. */
  samePlace: boolean;
};

const PIN_GAP_PX = 34;
const NAMED_IN_PIN = 3;

/** Stops too close to tell apart share one pin, which stands on the first of them. */
export function groupPins(points: readonly (MapStop & { x: number; y: number })[], gap = PIN_GAP_PX): PinGroup[] {
  const groups: (typeof points[number])[][] = [];
  for (const point of points) {
    const near = groups.find(([first]) => Math.hypot(first.x - point.x, first.y - point.y) < gap);
    if (near) near.push(point);
    else groups.push([point]);
  }
  return groups.map((group) => {
    const [first] = group;
    const numbers = group.flatMap((stop) => stop.number ?? []);
    const named = numbers.slice(0, NAMED_IN_PIN).join(", ");
    return {
      ids: group.map((stop) => stop.id),
      label: numbers.length > NAMED_IN_PIN ? `${named} +${numbers.length - NAMED_IN_PIN}` : named,
      bed: numbers.length < group.length,
      x: first.x,
      y: first.y,
      samePlace: group.length > 1 && group.every((stop) => stop.latitude === first.latitude && stop.longitude === first.longitude),
    };
  });
}

/** The stop a press on a shared pin leads to: the one after `focusId`, and after the last the first again. */
export function nextInGroup(group: PinGroup, focusId: string | null): string {
  const index = focusId === null ? -1 : group.ids.indexOf(focusId);
  return group.ids[(index + 1) % group.ids.length];
}

/** What the pins need of a Mapbox map. */
type PinMap = {
  project(point: [longitude: number, latitude: number]): { x: number; y: number };
  on(type: "move", listener: () => void): unknown;
  off(type: "move", listener: () => void): unknown;
  getContainer(): { clientWidth: number };
};
type PinElement = { style: { transform: string; setProperty(name: string, value: string): void } };

/** Half of the widest name with a little air: closer to the edge than this, the name moves away from it. */
const NAME_ROOM_PX = 118;

/**
 * Keeps the pins on their places while the map moves. Only pins that join or part are worth a render, so the positions
 * go straight to the elements. A pin is known by its first stop.
 */
export function createPinLayout(map: PinMap, stops: readonly MapStop[]) {
  const read = () => groupPins(stops.map((stop) => {
    const { x, y } = map.project([stop.longitude, stop.latitude]);
    return { ...stop, x, y };
  }));
  const signature = (list: readonly PinGroup[]) => list.map((group) => group.ids.join(" ")).join("|");
  const elements = new Map<string, PinElement>();
  /** Where the pins are now; `groups` is what was last rendered, so its positions grow old. */
  let current = read();
  let groups = current;

  function put({ x, y }: PinGroup, element: PinElement) {
    const width = map.getContainer().clientWidth;
    const room = Math.min(NAME_ROOM_PX, width / 2);
    element.style.transform = `translate(${x}px, ${y}px)`;
    element.style.setProperty("--shift", `${Math.min(width - room, Math.max(room, x)) - x}px`);
  }

  return {
    getGroups: () => groups,

    /** `onChange` hears of pins that joined or parted. */
    subscribe(onChange: () => void): () => void {
      const follow = () => {
        current = read();
        for (const group of current) {
          const element = elements.get(group.ids[0]);
          if (element) put(group, element);
        }
        if (signature(current) === signature(groups)) return;
        groups = current;
        onChange();
      };
      map.on("move", follow);
      follow();
      return () => { map.off("move", follow); };
    },

    /** The element of the pin whose first stop is `stopId`. Returns a way to let go of it. */
    attach(stopId: string, element: PinElement): () => void {
      elements.set(stopId, element);
      const group = current.find(({ ids }) => ids[0] === stopId);
      if (group) put(group, element);
      return () => { if (elements.get(stopId) === element) elements.delete(stopId); };
    },
  };
}

/* ---------- Going through the day ---------- */

/** Where `‹` and `›` lead. Null is the whole day, which comes before the first stop; undefined is nowhere. */
export function stepsFrom(stops: readonly MapStop[], focusId: string | null): { back: string | null | undefined; next: string | undefined } {
  const index = stops.findIndex((stop) => stop.id === focusId);
  return { back: index < 0 ? undefined : stops[index - 1]?.id ?? null, next: stops[index + 1]?.id };
}

export type RouteState = "empty" | "single" | "known" | "pending" | "partly" | "straight";

/** What can be said about the way through a day. Staying at the same place is no way. */
export function routeState({ stops, back }: DaySchedule): RouteState {
  if (!back && !stops.some((stop) => stop.number !== null)) return "empty";
  const states = [...stops.map(({ leg }) => leg), back?.leg].flatMap((leg) => (leg && leg.metres !== 0 ? leg.state : []));
  if (states.length === 0) return "single";
  if (states.every((state) => state === "ok")) return "known";
  if (states.some((state) => state === "idle" || state === "pending")) return "pending";
  return states.includes("ok") ? "partly" : "straight";
}

/* ---------- The line ---------- */

export type RouteKind = LegMode | "straight";
type Position = [longitude: number, latitude: number];
type RouteLine = { type: "Feature"; properties: { id: string; kind: RouteKind }; geometry: { type: "LineString"; coordinates: Position[] } };

/** Less than this between the end of the road and the place is hidden by its pin. */
const VISIBLE_GAP_METRES = 50;
const METRES_PER_DEGREE = 111_320;
const cosOf = (latitude: number) => Math.cos((latitude * Math.PI) / 180);

function isApart(from: Position, to: Position): boolean {
  return Math.hypot((from[0] - to[0]) * cosOf(to[1]), from[1] - to[1]) * METRES_PER_DEGREE > VISIBLE_GAP_METRES;
}

/** The ways between the stops of a day. Every line carries the id of the stop it leads to. */
export function routeFeatures(
  stops: readonly MapStop[], schedule: DaySchedule, routeOf: (key: string) => RouteLeg | undefined,
): { type: "FeatureCollection"; features: RouteLine[] } {
  const legs = new Map<string | undefined, DayLeg | null>(schedule.stops.map((stop) => [stop.id, stop.leg]));
  if (schedule.back) legs.set(stops.at(-1)?.id, schedule.back.leg);
  const features = stops.flatMap((stop, index): RouteLine[] => {
    const from = stops[index - 1];
    const leg = legs.get(stop.id);
    if (!from || !leg || leg.metres === 0) return [];
    const line = (kind: RouteKind, coordinates: Position[]): RouteLine => ({ type: "Feature", properties: { id: stop.id, kind }, geometry: { type: "LineString", coordinates } });
    const start: Position = [from.longitude, from.latitude];
    const end: Position = [stop.longitude, stop.latitude];
    const route = routeOf(leg.key);
    const road = route?.available ? route.geometry ?? [] : [];
    if (road.length < 2) return [line("straight", [start, end])];
    const last = road[road.length - 1];
    return [
      line(leg.mode, road),
      ...(isApart(road[0], start) ? [line("straight", [start, road[0]])] : []),
      ...(isApart(last, end) ? [line("straight", [last, end])] : []),
    ];
  });
  return { type: "FeatureCollection", features };
}

/* ---------- The camera ---------- */

const NEIGHBOUR_KM = 2.5;

/** What to look at: the stop with its neighbours if they are near, or the whole day. */
export function focusPoints(stops: readonly MapStop[], focusId: string | null, kmBetween: (from: Point, to: Point) => number): readonly MapStop[] {
  const index = stops.findIndex((stop) => stop.id === focusId);
  if (index < 0) return stops;
  const focus = stops[index];
  return stops.filter((stop, at) => at === index || (Math.abs(at - index) === 1 && kmBetween(focus, stop) <= NEIGHBOUR_KM));
}

export type MapBounds = [[west: number, south: number], [east: number, north: number]];

/** The frame around `points`, never less than `minKm` wide or high. */
export function boundsOf(points: readonly Point[], minKm = 0.5): MapBounds {
  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  const around = (values: number[], minimum: number) => {
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const spare = Math.max(0, minimum - (high - low)) / 2;
    return [low - spare, high + spare];
  };
  const degrees = (minKm * 1000) / METRES_PER_DEGREE;
  const [south, north] = around(latitudes, degrees);
  const [west, east] = around(longitudes, degrees / cosOf((south + north) / 2));
  return [[west, south], [east, north]];
}

/** The stop that was chosen, with the stops of the shared pin it was chosen from. */
export type MapFocus = { id: string; group: readonly string[] | null };
export type MapFrame = { bounds: MapBounds; maxZoom: number };

/** Where the camera stands. A day without places shows `elsewhere`: where the trip goes, from further away. */
export function mapFrame(
  stops: readonly MapStop[], focus: MapFocus | null, elsewhere: readonly Point[], kmBetween: (from: Point, to: Point) => number,
): MapFrame {
  if (stops.length === 0) return { bounds: boundsOf(elsewhere, 8), maxZoom: 13 };
  const together = stops.filter(({ id }) => focus?.group?.includes(id));
  if (together.length > 1) return { bounds: boundsOf(together, 0.15), maxZoom: 17 };
  return { bounds: boundsOf(focusPoints(stops, focus?.id ?? null, kmBetween)), maxZoom: 16 };
}

export type MapPadding = { top: number; right: number; bottom: number; left: number };

/** Room the controls, the card and Mapbox's own signs take on each side of the map. */
const MAP_INSETS: Record<MapLayout, MapPadding> = {
  side: { top: 76, right: 60, bottom: 190, left: 60 },
  dock: { top: 66, right: 48, bottom: 38, left: 48 },
  full: { top: 150, right: 56, bottom: 212, left: 56 },
  low: { top: 84, right: 48, bottom: 34, left: 48 },
};
const LEAST_ROOM_PX = 80;

/** The insets, made smaller on a small map: with more padding than canvas Mapbox does not move the camera at all. */
export function mapPadding(layout: MapLayout, width: number, height: number): MapPadding {
  const { top, right, bottom, left } = MAP_INSETS[layout];
  const share = (size: number, taken: number) => Math.min(1, Math.max(0, size - LEAST_ROOM_PX) / taken);
  const across = share(width, left + right);
  const down = share(height, top + bottom);
  return { top: Math.floor(top * down), right: Math.floor(right * across), bottom: Math.floor(bottom * down), left: Math.floor(left * across) };
}

/* ---------- The outline that stands in for a map without places ---------- */

export type NameSide = "right" | "left";
/** In units of the outline: beside the narrowest list one is a third of a pixel. */
const NAME = { height: 44, letter: 20, gap: 22, dot: 8 };

/** On which side of its dot every name fits, or null where it would lie over another one. The first names go first. */
export function nameSides(points: readonly { x: number; y: number; name: string }[], width: number): (NameSide | null)[] {
  type Box = { left: number; right: number; top: number; bottom: number };
  const taken: Box[] = points.map(({ x, y }) => ({ left: x - NAME.dot, right: x + NAME.dot, top: y - NAME.dot, bottom: y + NAME.dot }));
  return points.map(({ x, y, name }) => {
    const length = name.length * NAME.letter;
    const [top, bottom] = [y - NAME.height / 2, y + NAME.height / 2];
    const boxes = {
      right: { left: x + NAME.gap, right: x + NAME.gap + length, top, bottom },
      left: { left: x - NAME.gap - length, right: x - NAME.gap, top, bottom },
    };
    const fits = (box: Box) => box.left >= 0 && box.right <= width
      && !taken.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top);
    const side = (["right", "left"] as const).find((option) => fits(boxes[option])) ?? null;
    if (side) taken.push(boxes[side]);
    return side;
  });
}
