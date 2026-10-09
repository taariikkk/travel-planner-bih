import { apiFetch } from "../../lib/api";
import { text, type Language } from "../../lib/i18n";
import type { WeatherResponse } from "./types";
import { formatWeatherDate, sarajevoDate, weatherCondition, weatherViewState } from "./weather-presentation";
import styles from "./destination.module.css";

type Props = { latitude: number | null | undefined; longitude: number | null | undefined; language: Language };

export function DestinationWeatherFallback({ language }: { language: Language }) {
  return <p className={styles.weatherStatus} role="status">{text[language].destinationExtras.weatherDetails.loading}</p>;
}

export default async function DestinationWeather({ latitude, longitude, language }: Props) {
  const labels = text[language].destinationExtras.weatherDetails;
  if (weatherViewState(null, latitude != null && longitude != null) === "noCoordinates") {
    return <p className={styles.weatherStatus}>{labels.noCoordinates}</p>;
  }

  const query = new URLSearchParams({ lat: String(latitude), lng: String(longitude), date: sarajevoDate() });
  let weather: WeatherResponse | null = null;
  try {
    const response = await apiFetch(`/api/weather?${query}`, { cache: "no-store" });
    if (response.ok) weather = await response.json() as WeatherResponse;
  } catch { /* The destination page stays usable when weather is unavailable. */ }
  if (weather === null || weatherViewState(weather) === "unavailable") {
    return <p className={styles.weatherStatus}>{labels.unavailable}</p>;
  }

  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const stale = weather.forecast?.isStale === true || weather.climate?.isStale === true;
  return <div className={styles.weatherBlock}>
    {weather.forecast?.data.length ? <ol className={styles.weatherForecast} aria-label={labels.forecastLabel}>
      {weather.forecast.data.map((day) => <li key={day.date} className={styles.weatherDay}>
        <time dateTime={day.date}>{formatWeatherDate(day.date, language)}</time>
        <span className={styles.weatherCondition}>{labels.conditions[weatherCondition(day.weatherCode)]}</span>
        <span className={styles.weatherTemperatures}>
          {day.minTemperatureC == null ? "—" : `${number.format(day.minTemperatureC)}°`}
          <strong>{day.maxTemperatureC == null ? "—" : `${number.format(day.maxTemperatureC)}°`}</strong>
        </span>
        <small>{day.precipitationProbabilityPercent == null
          ? labels.precipitationUnavailable
          : labels.precipitation(number.format(day.precipitationProbabilityPercent))}</small>
      </li>)}
    </ol> : <p className={styles.weatherStatus}>{labels.forecastUnavailable}</p>}
    {weather.climate ? <p className={styles.climateAverage}>
      <span>{labels.monthlyAverage}</span>
      <strong>{number.format(weather.climate.data.averageTemperatureC)} °C</strong>
      <small>{labels.referencePeriod(weather.climate.data.referencePeriod)}</small>
    </p> : null}
    {stale ? <p className={styles.weatherNotice}>{labels.stale}</p> : null}
    <p className={styles.weatherAttribution}>{labels.attribution}: <a href={weather.attribution.url} target="_blank" rel="noreferrer">{weather.attribution.name}</a> · {weather.attribution.license}</p>
  </div>;
}
