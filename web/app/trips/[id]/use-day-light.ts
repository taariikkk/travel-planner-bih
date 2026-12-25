import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { TripDetails } from "../../lib/api";
import { type DayWeather, weatherOf, weatherRequest, type WeatherRequest } from "../../lib/day-light";
import { createDayWeather } from "../../lib/day-weather";
import { placeOfDay, weatherPoint } from "../../lib/itinerary";
import { fetchWeather } from "../trip-weather";
import { useSarajevoToday } from "./use-sarajevo-now";

/** Where and when a day of the trip is, and its weather. */
export type LightOfDay = {
  date: string;
  latitude: number;
  longitude: number;
  isToday: boolean;
  /** What its weather is asked by; null once the day is over. */
  request: WeatherRequest | null;
  weather: DayWeather | null;
};

/**
 * The light of the days that have a date and are somewhere, by their number. Weather is asked for only for the days on
 * screen. It follows the saved plan and not an item in the hand, so nothing changes while one is held.
 */
export function useDayLight({ days, destinations }: Pick<TripDetails, "days" | "destinations">, daysOnScreen: readonly number[]): ReadonlyMap<number, LightOfDay> {
  const [source] = useState(() => createDayWeather(fetchWeather));
  const answers = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot);
  const today = useSarajevoToday();

  const lights = useMemo(() => new Map(days.flatMap(({ dayNumber, date }): [number, LightOfDay][] => {
    const place = date && placeOfDay({ days, destinations }, dayNumber);
    if (!date || !place) return [];
    const request = weatherRequest(date, weatherPoint(place, destinations), today);
    const answer = request && answers.get(request.key);
    return [[dayNumber, { date, latitude: place.latitude, longitude: place.longitude, isToday: date === today, request, weather: answer ? weatherOf(date, answer) : null }]];
  })), [answers, days, destinations, today]);

  /** As text: the effect runs only when something else is needed. */
  const needed = JSON.stringify(daysOnScreen.flatMap((dayNumber) => lights.get(dayNumber)?.request ?? []));
  useEffect(() => source.watch(JSON.parse(needed) as WeatherRequest[]), [needed, source]);
  useEffect(() => () => source.stop(), [source]);
  return lights;
}
