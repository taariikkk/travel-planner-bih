import assert from "node:assert/strict";
import test from "node:test";
import { axisShare, sarajevoNow, sarajevoOffset, skyBlocks, sunTimes, weatherOf, weatherRequest } from "./day-light.ts";

const mostar = { latitude: 43.3436, longitude: 17.8078 };
const near = (actual, expected, by = 6) => assert.ok(Math.abs(actual - expected) <= by, `${actual} is not within ${by} of ${expected}`);
const clock = (hours, minutes) => hours * 60 + minutes;

test("the sun of Mostar in May and of Sarajevo on the shortest day", () => {
  const may = sunTimes("2027-05-14", mostar, sarajevoOffset("2027-05-14"));
  near(may.rise, clock(5, 27));
  near(may.set, clock(20, 6));
  const december = sunTimes("2026-12-21", { latitude: 43.8563, longitude: 18.4131 }, sarajevoOffset("2026-12-21"));
  near(december.rise, clock(7, 15));
  near(december.set, clock(16, 11));
  for (const minutes of [may.rise, may.set, december.rise, december.set]) assert.ok(Number.isInteger(minutes));
});

test("the clock is the one of the day itself, also on the days when it is moved", () => {
  assert.deepEqual(["2027-03-27", "2027-03-28", "2027-07-01", "2027-10-30", "2027-10-31"].map(sarajevoOffset), [60, 120, 120, 120, 60]);
});

test("now is what the clocks in Sarajevo show, wherever the traveller is", () => {
  assert.deepEqual(sarajevoNow(new Date("2027-05-13T22:30:00Z")), { date: "2027-05-14", minutes: 30 });
  assert.deepEqual(sarajevoNow(new Date("2027-01-10T22:59:59Z")), { date: "2027-01-10", minutes: clock(23, 59) });
  assert.deepEqual(sarajevoNow(new Date("2027-01-10T23:00:00Z")), { date: "2027-01-11", minutes: 0 });
});

test("the sky runs from four in the morning to midnight", () => {
  assert.deepEqual([0, 240, 840, 1440, 1500].map(axisShare), [0, 0, 0.5, 1, 1]);
});

test("a stop stands in the sky when its time is known, and is cut where the sky ends", () => {
  const stop = (id, arrive, end) => ({ id, arrive, end });
  assert.deepEqual(skyBlocks([
    stop("morning", 540, 600), stop("unknown", null, null), stop("evening", 1380, 1500), stop("night after", 1470, 1530), stop("early", 180, 300), stop("before dawn", 60, 120),
  ]), [
    { id: "morning", from: 0.25, to: 0.3 }, { id: "evening", from: 0.95, to: 1 }, { id: "early", from: 0, to: 0.05 },
  ]);
});

const TODAY = "2027-05-10";
const asked = (...dates) => dates.map((date) => weatherRequest(date, mostar, TODAY)?.date ?? null);

test("the days that have a forecast are asked for by the week, counted from today", () => {
  assert.deepEqual(asked("2027-05-10", "2027-05-13", "2027-05-16"), ["2027-05-10", "2027-05-10", "2027-05-10"]);
  assert.deepEqual(asked("2027-05-17", "2027-05-23"), ["2027-05-17", "2027-05-17"]);
  assert.deepEqual(asked("2027-05-24", "2027-05-25"), ["2027-05-24", "2027-05-24"]);
  // Over the new year too.
  assert.equal(weatherRequest("2027-01-03", mostar, "2026-12-28")?.date, "2026-12-28");
  assert.equal(weatherRequest("2027-01-05", mostar, "2026-12-28")?.date, "2027-01-04");
});

test("later days are asked for once a month, by a day that is sure to have no forecast", () => {
  assert.deepEqual(asked("2027-05-26", "2027-05-31"), ["2027-05-31", "2027-05-31"]);
  assert.deepEqual(asked("2027-06-01", "2027-06-20", "2027-12-05", "2028-02-01"), ["2027-06-30", "2027-06-30", "2027-12-31", "2028-02-29"]);
});

test("a day that is over is not asked for", () => {
  assert.deepEqual(asked("2027-05-09", "2026-05-10"), [null, null]);
});

test("a request is known by its place and its date", () => {
  const { key, latitude, longitude } = weatherRequest("2027-05-12", mostar, TODAY);
  assert.deepEqual({ latitude, longitude }, mostar);
  assert.equal(weatherRequest("2027-05-14", { latitude: 43.3401, longitude: 17.8102 }, TODAY).key, key);
  assert.notEqual(weatherRequest("2027-05-14", { latitude: 43.36, longitude: 17.8102 }, TODAY).key, key);
  assert.notEqual(weatherRequest("2027-05-18", mostar, TODAY).key, key);
});

const forecast = (days, isStale = false) => ({ data: days.map(([date, maxTemperatureC, weatherCode = 1]) => ({ date, maxTemperatureC, weatherCode })), fetchedAt: "", isStale });
const climate = (month, averageTemperatureC) => ({ data: { month, averageTemperatureC, referencePeriod: "1991–2020" }, fetchedAt: "", isStale: false });

test("a day has its own forecast and never the one of the day beside it", () => {
  const answer = { forecast: forecast([["2027-05-12", 23.6, 1], ["2027-05-14", 17.2, 61]]), climate: climate(5, 18.4) };
  assert.deepEqual(weatherOf("2027-05-12", answer), { kind: "forecast", degrees: 24, code: 1 });
  assert.deepEqual(weatherOf("2027-05-14", answer), { kind: "forecast", degrees: 17, code: 61 });
  assert.deepEqual(weatherOf("2027-05-13", answer), { kind: "average", degrees: 18, month: 5 });
});

test("without a forecast there is the average of the month, of that month alone", () => {
  assert.deepEqual(weatherOf("2027-05-31", { forecast: null, climate: climate(5, -0.3) }), { kind: "average", degrees: 0, month: 5 });
  assert.deepEqual(weatherOf("2027-05-12", { forecast: forecast([["2027-05-12", null]]), climate: climate(5, 18.4) }), { kind: "average", degrees: 18, month: 5 });
  assert.equal(weatherOf("2027-06-01", { forecast: forecast([["2027-05-31", 20]]), climate: climate(5, 18.4) }), null);
  assert.equal(weatherOf("2027-06-01", { forecast: null, climate: null }), null);
});

test("an old forecast is not passed off as today's", () => {
  assert.deepEqual(weatherOf("2027-05-12", { forecast: forecast([["2027-05-12", 23.6]], true), climate: climate(5, 18.4) }), { kind: "average", degrees: 18, month: 5 });
});
