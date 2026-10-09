import type { Language } from "../../lib/i18n";
import type { WeatherResponse } from "./types";

export type WeatherCondition = "clear" | "mostlyClear" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "showers" | "storm" | "unknown";
export type WeatherViewState = "full" | "climateOnly" | "unavailable" | "noCoordinates";

export function weatherViewState(weather: WeatherResponse | null, hasCoordinates = true): WeatherViewState {
  if (!hasCoordinates) return "noCoordinates";
  if (weather?.forecast?.data.length) return "full";
  if (weather?.climate) return "climateOnly";
  return "unavailable";
}

export function weatherCondition(code: number): WeatherCondition {
  if (code === 0) return "clear";
  if (code === 1 || code === 2) return "mostlyClear";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code >= 61 && code <= 67) return "rain";
  if (code >= 71 && code <= 77) return "snow";
  if (code >= 80 && code <= 86) return "showers";
  if (code >= 95 && code <= 99) return "storm";
  return "unknown";
}

export function sarajevoDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Sarajevo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function formatWeatherDate(value: string, language: Language): string {
  return new Intl.DateTimeFormat(language, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${value}T12:00:00Z`));
}
