// The light of a day and its weather: when the sun rises and sets, and which forecast the day needs.
// No runtime imports: node's test runner loads this file as it is.
import type { WeatherResponse } from "../destinations/[slug]/types";

type Point = { latitude: number; longitude: number };

/* ---------- The clock of Bosnia and Herzegovina, wherever the traveller looks from ---------- */

const CLOCK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Sarajevo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const DAY_MS = 86_400_000;

export function sarajevoNow(now: Date): { date: string; minutes: number } {
  const parts = Object.fromEntries(CLOCK.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Minutes ahead of UTC on that date. Read at noon, so a night in which the clock is moved counts as the day after it. */
export function sarajevoOffset(date: string): number {
  return sarajevoNow(new Date(`${date}T12:00:00Z`)).minutes - 12 * 60;
}

/* ---------- The sun ---------- */

const radians = (degrees: number) => (degrees * Math.PI) / 180;
/** The centre of the sun this far from straight up: its edge touches the horizon, and the air bends the light. */
const HORIZON = Math.cos(radians(90.833));

/** Sunrise and sunset in minutes after midnight, by the short formula of NOAA. Right to a few minutes, mountains left aside. */
export function sunTimes(date: string, { latitude, longitude }: Point, offsetMinutes: number): { rise: number; set: number } {
  const noonUtc = Date.parse(`${date}T12:00:00Z`);
  const dayOfYear = Math.floor((noonUtc - Date.UTC(new Date(noonUtc).getUTCFullYear(), 0, 1)) / DAY_MS);
  const year = (2 * Math.PI * dayOfYear) / 365;
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(year) - 0.032077 * Math.sin(year) - 0.014615 * Math.cos(2 * year) - 0.040849 * Math.sin(2 * year));
  const tilt = 0.006918 - 0.399912 * Math.cos(year) + 0.070257 * Math.sin(year) - 0.006758 * Math.cos(2 * year) + 0.000907 * Math.sin(2 * year)
    - 0.002697 * Math.cos(3 * year) + 0.00148 * Math.sin(3 * year);
  const north = radians(latitude);
  const halfDay = Math.acos(HORIZON / (Math.cos(north) * Math.cos(tilt)) - Math.tan(north) * Math.tan(tilt)) * (180 / Math.PI) * 4;
  const noon = 720 - 4 * longitude - equation + offsetMinutes;
  return { rise: Math.round(noon - halfDay), set: Math.round(noon + halfDay) };
}

/* ---------- The sky of a day, drawn from 04:00 to midnight ---------- */

const SKY_FROM = 4 * 60;
const SKY_MINUTES = 20 * 60;

/** Where a minute of the day stands in the sky, from 0 to 1. */
export function axisShare(minutes: number): number {
  return Math.min(1, Math.max(0, (minutes - SKY_FROM) / SKY_MINUTES));
}

/** The stops with a known time as parts of the sky. What lies outside of it is left out. */
export function skyBlocks(stops: readonly { id: string; arrive: number | null; end: number | null }[]): { id: string; from: number; to: number }[] {
  return stops.flatMap(({ id, arrive, end }) => {
    if (arrive === null || end === null) return [];
    const [from, to] = [axisShare(arrive), axisShare(end)];
    return from < to ? [{ id, from, to }] : [];
  });
}

/* ---------- The weather ---------- */

/** The API forecasts 16 days ahead, today included, and answers with up to seven days from the one it is asked for. */
const HORIZON_DAYS = 16;
const WINDOW_DAYS = 7;

export type WeatherRequest = Point & { key: string; date: string };

const isoDate = (milliseconds: number) => new Date(milliseconds).toISOString().slice(0, 10);

/**
 * What to ask for a day, or null when it is over. The weeks are counted from today, so the days of a stay share their
 * requests, and the first one is the same that the page of a destination asks.
 */
export function weatherRequest(date: string, { latitude, longitude }: Point, today: string): WeatherRequest | null {
  const start = Date.parse(today);
  const ahead = Math.round((Date.parse(date) - start) / DAY_MS);
  if (ahead < 0) return null;
  const [year, month] = date.split("-").map(Number);
  // Later there is only the average of the month. Its last day is certain to be past the forecast as well.
  const asked = ahead < HORIZON_DAYS ? isoDate(start + (ahead - (ahead % WINDOW_DAYS)) * DAY_MS) : isoDate(Date.UTC(year, month, 0));
  // The API rounds places to the same two decimals.
  return { key: `${latitude.toFixed(2)},${longitude.toFixed(2)} ${asked}`, date: asked, latitude, longitude };
}

export type DayWeather =
  | { kind: "forecast"; /** The highest of the day. */ degrees: number; code: number }
  | { kind: "average"; /** Of the whole month, night and day. */ degrees: number; month: number };

/** Whole degrees; without the minus of a rounded -0.3. */
const whole = (degrees: number) => Math.round(degrees) + 0;

/** The weather of exactly this day. An old forecast (Open-Meteo did not answer) is not passed off as today's. */
export function weatherOf(date: string, { forecast, climate }: Pick<WeatherResponse, "forecast" | "climate">): DayWeather | null {
  const day = forecast?.isStale ? undefined : forecast?.data.find((one) => one.date === date);
  if (day && day.maxTemperatureC !== null) return { kind: "forecast", degrees: whole(day.maxTemperatureC), code: day.weatherCode };
  const month = Number(date.slice(5, 7));
  return climate?.data.month === month ? { kind: "average", degrees: whole(climate.data.averageTemperatureC), month } : null;
}
