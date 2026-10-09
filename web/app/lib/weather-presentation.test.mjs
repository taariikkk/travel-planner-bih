import test from "node:test";
import assert from "node:assert/strict";
import { formatWeatherDate, sarajevoDate, weatherCondition, weatherViewState } from "../destinations/[slug]/weather-presentation.ts";

test("WMO codes are grouped into stable presentation conditions", () => {
  assert.equal(weatherCondition(0), "clear");
  assert.equal(weatherCondition(2), "mostlyClear");
  assert.equal(weatherCondition(63), "rain");
  assert.equal(weatherCondition(75), "snow");
  assert.equal(weatherCondition(95), "storm");
  assert.equal(weatherCondition(500), "unknown");
});

test("Sarajevo date follows the application timezone around UTC midnight", () => {
  assert.equal(sarajevoDate(new Date("2026-01-15T23:30:00Z")), "2026-01-16");
  assert.equal(sarajevoDate(new Date("2026-07-15T22:30:00Z")), "2026-07-16");
});

test("weather dates are localized without shifting the calendar day", () => {
  assert.match(formatWeatherDate("2026-10-09", "bs"), /9/);
  assert.match(formatWeatherDate("2026-10-09", "en"), /9/);
});

test("weather view distinguishes full, climate-only, error, and missing-coordinate states", () => {
  const base = {
    latitude: 43.8563, longitude: 18.4131, requestedDate: "2026-10-09", timezone: "Europe/Sarajevo",
    climate: { data: { month: 10, averageTemperatureC: 13.4, referencePeriod: "1991–2020" }, fetchedAt: "2026-10-09T10:00:00Z", isStale: false },
    attribution: { name: "Open-Meteo", url: "https://open-meteo.com/", license: "CC BY 4.0" },
  };
  assert.equal(weatherViewState({ ...base, forecast: { data: [{ date: "2026-10-09" }], fetchedAt: "2026-10-09T10:00:00Z", isStale: false } }), "full");
  assert.equal(weatherViewState({ ...base, forecast: null }), "climateOnly");
  assert.equal(weatherViewState(null), "unavailable");
  assert.equal(weatherViewState(null, false), "noCoordinates");
});
