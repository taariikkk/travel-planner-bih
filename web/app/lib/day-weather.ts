// Asks for the weather of the days on screen. Weather is an extra: without an answer the day just does not mention it.
// No runtime imports: node's test runner loads this file as it is.
import type { WeatherResponse } from "../destinations/[slug]/types";
import type { WeatherRequest } from "./day-light";

/** How long the traveller has to stay on a day before its weather is asked for. */
export const WEATHER_DELAY_MS = 600;

/** `load` gives null when there is no weather to be had, and rejects only when it is aborted. */
export function createDayWeather(load: (request: WeatherRequest, signal: AbortSignal) => Promise<WeatherResponse | null>) {
  /** By the key of the request. */
  let answers: ReadonlyMap<string, WeatherResponse> = new Map();
  const onTheWay = new Map<string, AbortController>();
  const failed = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  async function ask(request: WeatherRequest) {
    const { key } = request;
    const controller = new AbortController();
    onTheWay.set(key, controller);
    const answer = await load(request, controller.signal).catch(() => null);
    // The page was left meanwhile.
    if (onTheWay.get(key) !== controller) return;
    onTheWay.delete(key);
    if (!answer) {
      failed.add(key);
      return;
    }
    answers = new Map(answers).set(key, answer);
    for (const listener of [...listeners]) listener();
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => answers,

    /** What the days on screen need. A failure is not repeated by itself: only a day that comes back to the screen asks again. */
    watch(requests: readonly WeatherRequest[]) {
      clearTimeout(timer);
      const needed = new Map(requests.map((request) => [request.key, request]));
      for (const key of failed) if (!needed.has(key)) failed.delete(key);
      const missing = [...needed.values()].filter(({ key }) => !answers.has(key) && !onTheWay.has(key) && !failed.has(key));
      if (missing.length === 0) return;
      timer = setTimeout(() => { for (const request of missing) void ask(request); }, WEATHER_DELAY_MS);
    },

    /** The page is being left. */
    stop() {
      clearTimeout(timer);
      for (const controller of onTheWay.values()) controller.abort();
      onTheWay.clear();
    },
  };
}
