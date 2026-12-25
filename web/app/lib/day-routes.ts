// Asks for the routes of the days on screen. Mapbox does not allow routes to be stored, so they live here,
// in the memory of the open page, and nowhere else. No runtime imports: node's test runner loads this file as it is.
import type { DayRoute, RouteLeg } from "./api";
import type { LegAnswer, LegMode } from "./day-schedule";

type Answer = { ok: true; data: DayRoute } | { ok: false };

/** What was last asked for a day, and what a leg is that has no route: still on its way, or not to be had. */
type AskedDay = { keys: readonly string[]; missing: "pending" | "down" };

export type DayRoutesSnapshot = { legs: ReadonlyMap<string, RouteLeg>; days: ReadonlyMap<number, AskedDay> };

/** `signature` is the leg keys of the day in order, with spaces between them. */
export type WatchedDay = { dayNumber: number; signature: string };

export type DayRoutes = ReturnType<typeof createDayRoutes>;

/** How long the traveller has to stay on a day, or leave its order alone, before its route is asked for. */
export const ROUTE_DELAY_MS = 600;

export function legOf(snapshot: DayRoutesSnapshot, dayNumber: number, key: string): LegAnswer {
  const known = snapshot.legs.get(key);
  if (known) return known;
  const day = snapshot.days.get(dayNumber);
  return day?.keys.includes(key) ? day.missing : "idle";
}

/** `load` rejects only when it is aborted. `keyOf` is `legKey`, which this file may not import. */
export function createDayRoutes(
  load: (dayNumber: number, signal: AbortSignal) => Promise<Answer>,
  keyOf: (fromPlaceId: string, toPlaceId: string, mode: LegMode | null) => string,
) {
  let snapshot: DayRoutesSnapshot = { legs: new Map(), days: new Map() };
  let watched: readonly WatchedDay[] | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const requests = new Map<number, AbortController>();
  const listeners = new Set<() => void>();

  function show(change: Partial<DayRoutesSnapshot>) {
    snapshot = { ...snapshot, ...change };
    for (const listener of [...listeners]) listener();
  }

  function showDay(dayNumber: number, day: AskedDay | null, legs = snapshot.legs) {
    const days = new Map(snapshot.days);
    if (day) days.set(dayNumber, day);
    else days.delete(dayNumber);
    show({ days, legs });
  }

  async function ask(dayNumber: number, keys: readonly string[]) {
    requests.get(dayNumber)?.abort();
    const request = new AbortController();
    requests.set(dayNumber, request);
    showDay(dayNumber, { keys, missing: "pending" });
    const answer = await load(dayNumber, request.signal).catch(() => null);
    // Another order was asked for meanwhile, or the page was left.
    if (requests.get(dayNumber) !== request) return;
    requests.delete(dayNumber);
    const legs = new Map(snapshot.legs);
    for (const leg of answer?.ok ? answer.data.legs : []) {
      if (leg.available) legs.set(keyOf(leg.fromPlaceId, leg.toPlaceId, leg.requestedMode), leg);
    }
    showDay(dayNumber, { keys, missing: "down" }, legs);
  }

  /** A day that was asked for is not asked for again by itself, also when its answer lacked a leg. */
  function isMissing({ dayNumber, keys }: { dayNumber: number; keys: readonly string[] }): boolean {
    return snapshot.days.get(dayNumber)?.keys.join(" ") !== keys.join(" ") && !keys.every((key) => snapshot.legs.has(key));
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,

    /** The days on screen, or null while their order is not settled: an item is held, or a change is being saved. */
    watch(days: readonly WatchedDay[] | null) {
      clearTimeout(timer);
      watched = days;
      const missing = (days ?? []).map(({ dayNumber, signature }) => ({ dayNumber, keys: signature ? signature.split(" ") : [] })).filter(isMissing);
      if (missing.length === 0) return;
      timer = setTimeout(() => { for (const { dayNumber, keys } of missing) void ask(dayNumber, keys); }, ROUTE_DELAY_MS);
    },

    /** Asks for a day again at once, or once the pause is over. */
    retry(dayNumber: number) {
      const day = snapshot.days.get(dayNumber);
      if (day && watched) void ask(dayNumber, day.keys);
      else showDay(dayNumber, null);
    },

    /** The page is being left. Nothing that was still on its way will arrive, so it can be asked for again. */
    stop() {
      clearTimeout(timer);
      watched = null;
      const days = new Map(snapshot.days);
      for (const [dayNumber, request] of requests) {
        request.abort();
        days.delete(dayNumber);
      }
      requests.clear();
      show({ days });
    },
  };
}
