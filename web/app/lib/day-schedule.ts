// When the traveller gets where. Only a fixed time and a chosen stay are stored, everything else is worked out here.
// No runtime imports: node's test runner loads this file as it is.
import type { ItineraryItem, RouteLeg } from "./api";

export type LegMode = "walk" | "drive";
type Point = { latitude: number; longitude: number };

/** What is known about a leg: its route, or why there is none ("idle" was not asked for yet). */
export type LegAnswer = RouteLeg | "idle" | "pending" | "down";

export type DayLeg = {
  key: string;
  mode: LegMode;
  /** The mode the leg would have if the traveller left it to the app. */
  automatic: LegMode;
  state: "ok" | "idle" | "pending" | "down";
  minutes: number | null;
  metres: number | null;
  /** In a straight line; all there is to show without a route. */
  straightKm: number;
  gapMetres: number | null;
};

/** One item of a day in time. Times are minutes after midnight of that day and may pass 24:00; null is unknown. */
export type StopTimes = {
  id: string;
  /** Its number among the places of the day; free items have none. */
  number: number | null;
  minutes: number;
  /** The stay is a guess by the kind of place. */
  estimated: boolean;
  arrive: number | null;
  end: number | null;
  /** Minutes to spare before a fixed time, or past it. Late without an arrival is the least it can be: a leg on the way is not known. */
  wait: number;
  late: number;
  /** The way here from the place before. */
  leg: DayLeg | null;
};

type Tools = { minutesOf(item: ItineraryItem): number; kmBetween(from: Point, to: Point): number };

const DAY_START = 9 * 60;
const MIDNIGHT = 24 * 60;
/** A fixed time further back than this is not missed: it is in the night after, such as 00:30 after an evening out. */
const NEXT_DAY_AFTER = 12 * 60;
/** Mirrors `TripRouteService`, whose answer goes before this guess. */
const WALK_UP_TO_KM = 1.5;

export const automaticMode = (km: number): LegMode => (km <= WALK_UP_TO_KM ? "walk" : "drive");

/** Names a leg by its two places and the mode asked for (null: automatic). Item ids would not do: a new item has another one on the server. */
export function legKey(fromPlaceId: string, toPlaceId: string, mode: LegMode | null): string {
  return `${fromPlaceId}>${toPlaceId}:${mode ?? "auto"}`;
}

/** The automatic mode is stored as null, so that the leg keeps choosing for itself after the places move. */
export function storedMode(chosen: LegMode, automatic: LegMode): LegMode | null {
  return chosen === automatic ? null : chosen;
}

function minutesOfClock(time: string): number {
  const [hours, minutes] = time.split(":");
  return Number(hours) * 60 + Number(minutes);
}

function describeLeg(from: Point & { id: string }, item: ItineraryItem, to: Point & { id: string }, legOf: (key: string) => LegAnswer, tools: Tools): DayLeg {
  const key = legKey(from.id, to.id, item.travelMode);
  const straightKm = tools.kmBetween(from, to);
  if (from.id === to.id) {
    return { key, mode: item.travelMode ?? "walk", automatic: "walk", state: "ok", minutes: 0, metres: 0, straightKm, gapMetres: null };
  }
  const answer = legOf(key);
  const route = typeof answer === "string" ? null : answer;
  const automatic = item.travelMode === null && route ? route.travelMode : automaticMode(straightKm);
  const known = route?.available ? route : null;
  return {
    key,
    mode: item.travelMode ?? automatic,
    automatic,
    state: known ? "ok" : typeof answer === "string" ? answer : "down",
    // Neighbours can share a point on the road. "0 min" would read as a mistake.
    minutes: known ? Math.max(1, Math.ceil((known.durationSeconds ?? 0) / 60)) : null,
    metres: known?.distanceMeters ?? null,
    straightKm,
    gapMetres: known?.gapMeters ?? null,
  };
}

/** The items of one day, already in order, with their times and the ways between them. */
export function daySchedule(items: readonly ItineraryItem[], legOf: (key: string) => LegAnswer, tools: Tools): StopTimes[] {
  /** When the traveller is free to go on. `exact` is false after a leg without a known time: then it is the earliest it can be. */
  let clock = DAY_START;
  let exact = true;
  let previous: ItineraryItem["place"] = null;
  let number = 0;
  return items.map((item, index) => {
    const { place } = item;
    const leg = previous && place ? describeLeg(previous, item, place, legOf, tools) : null;
    let fixed = item.startTime === null ? null : minutesOfClock(item.startTime);
    if (index === 0 && fixed !== null) clock = fixed;
    if (leg?.minutes === null) exact = false;
    clock += leg?.minutes ?? 0;
    let wait = 0;
    let late = 0;
    if (fixed !== null) {
      if (clock - fixed > NEXT_DAY_AFTER) fixed += MIDNIGHT;
      late = Math.max(0, clock - fixed);
      if (late === 0) {
        wait = exact ? fixed - clock : 0;
        clock = fixed;
        exact = true;
      }
    }
    const arrive = exact ? clock : null;
    const minutes = tools.minutesOf(item);
    clock += minutes;
    if (place) {
      previous = place;
      number += 1;
    }
    return { id: item.id, number: place ? number : null, minutes, estimated: item.durationMinutes === null, arrive, end: exact ? clock : null, wait, late, leg };
  });
}

/** When the day ends, how much of it is spent on the way and how long that way is. Null while a part of it is not known. */
export function summaryOf(stops: readonly StopTimes[]): { end: number | null; travelMinutes: number | null; travelMetres: number | null } {
  const legs = stops.flatMap((stop) => stop.leg ?? []);
  const total = (of: (leg: DayLeg) => number | null) => legs.reduce<number | null>((sum, leg) => {
    const value = of(leg);
    return sum === null || value === null ? null : sum + value;
  }, 0);
  return { end: stops.at(-1)?.end ?? null, travelMinutes: total((leg) => leg.minutes), travelMetres: total((leg) => leg.metres) };
}

/** Minutes after midnight as "09:05". */
export function clockOf(minutes: number): { time: string; nextDay: boolean } {
  const pad = (value: number) => String(value).padStart(2, "0");
  return { time: `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`, nextDay: minutes >= MIDNIGHT };
}

/** The time a missed fixed time can be moved to: the arrival, up to the next five minutes. Null when that is past midnight. */
export function moveTo(arrive: number): string | null {
  const next = Math.ceil(arrive / 5) * 5;
  return next < MIDNIGHT ? clockOf(next).time : null;
}
