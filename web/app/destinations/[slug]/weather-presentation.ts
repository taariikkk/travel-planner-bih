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

/** A day's temperature range as a share (percent) of the scale shared by every day in the panel. */
export type RangeBar = { left: number; width: number };

/** Below this width a range bar would read as missing. */
const MIN_BAR_PERCENT = 2;
const round2 = (value: number) => Math.round(value * 100) / 100;

export function temperatureRangeScale(
  days: readonly { minTemperatureC: number; maxTemperatureC: number }[],
): { min: number; max: number; bars: RangeBar[] } {
  if (days.length === 0) return { min: 0, max: 0, bars: [] };
  let min = Infinity;
  let max = -Infinity;
  for (const day of days) {
    min = Math.min(min, day.minTemperatureC);
    max = Math.max(max, day.maxTemperatureC);
  }
  const span = max - min;
  const bars = days.map((day): RangeBar => {
    if (span <= 0) return { left: 0, width: 100 };
    const left = ((day.minTemperatureC - min) / span) * 100;
    const width = ((day.maxTemperatureC - day.minTemperatureC) / span) * 100;
    if (width >= MIN_BAR_PERCENT) return { left: round2(left), width: round2(width) };
    // A narrow day keeps its centre and grows to the minimum width, staying inside the scale.
    const centred = left + width / 2 - MIN_BAR_PERCENT / 2;
    return { left: round2(Math.min(100 - MIN_BAR_PERCENT, Math.max(0, centred))), width: MIN_BAR_PERCENT };
  });
  return { min, max, bars };
}
