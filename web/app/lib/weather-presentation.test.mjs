import test from "node:test";
import assert from "node:assert/strict";
import { formatWeatherDate, sarajevoDate, temperatureRangeScale, weatherCondition, weatherViewState } from "../destinations/[slug]/weather-presentation.ts";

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

const day = (minTemperatureC, maxTemperatureC) => ({ minTemperatureC, maxTemperatureC });

test("temperatureRangeScale places every day on one shared scale", () => {
  assert.deepEqual(temperatureRangeScale([day(10, 20), day(15, 25)]), {
    min: 10, max: 25, bars: [{ left: 0, width: 66.67 }, { left: 33.33, width: 66.67 }],
  });
});

test("temperatureRangeScale fills the scale for a single flat day and returns nothing for no days", () => {
  assert.deepEqual(temperatureRangeScale([day(5, 5)]).bars, [{ left: 0, width: 100 }]);
  assert.deepEqual(temperatureRangeScale([]), { min: 0, max: 0, bars: [] });
});

test("temperatureRangeScale never draws a bar narrower than 2 percent", () => {
  assert.deepEqual(temperatureRangeScale([day(0, 10), day(5, 5)]).bars[1], { left: 49, width: 2 });
  assert.deepEqual(temperatureRangeScale([day(0, 10), day(10, 10)]).bars[1], { left: 98, width: 2 });
});
