import { apiFetch } from "../../lib/api";
import type { Language } from "../../lib/i18n";
import type { WeatherResponse } from "./types";
import { WeatherPill } from "./weather-pill";
import { sarajevoDate } from "./weather-presentation";
import styles from "./weather.module.css";

type Props = { latitude: number; longitude: number; destinationName: string; language: Language };

/** Same footprint as the pill, so the arrival toolbar does not shift when the forecast arrives. */
export function WeatherPillFallback() {
  return <span className={styles.pillFallback} aria-hidden="true" />;
}

export default async function DestinationWeather({ latitude, longitude, destinationName, language }: Props) {
  const query = new URLSearchParams({ lat: String(latitude), lng: String(longitude), date: sarajevoDate() });
  let weather: WeatherResponse | null = null;
  try {
    const response = await apiFetch(`/api/weather?${query}`, { cache: "no-store" });
    if (response.ok) weather = await response.json() as WeatherResponse;
  } catch { /* The destination page stays usable when weather is unavailable. */ }
  return <WeatherPill data={weather} destinationName={destinationName} language={language} />;
}
