import type { WeatherResponse } from "../destinations/[slug]/types";
import { apiFetch } from "../lib/api";
import type { WeatherRequest } from "../lib/day-light";

/** Null when there is no weather to be had. Rejects only when it is aborted. */
export async function fetchWeather({ latitude, longitude, date }: WeatherRequest, signal: AbortSignal): Promise<WeatherResponse | null> {
  const query = new URLSearchParams({ lat: String(latitude), lng: String(longitude), date });
  try {
    const response = await apiFetch(`/api/weather?${query}`, { signal });
    return response.ok ? await response.json() as WeatherResponse : null;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return null;
  }
}
