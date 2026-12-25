import assert from "node:assert/strict";
import test from "node:test";
import { createDayWeather, WEATHER_DELAY_MS } from "./day-weather.ts";

const request = (key) => ({ key, date: "2027-05-10", latitude: 43.34, longitude: 17.81 });

/** Stands in for the API. A request waits until it is answered, or with null when there is no weather to be had. */
function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const requests = [];
  const weather = createDayWeather(({ key }, signal) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    requests.push({ key, signal, resolve });
  }));
  let changes = 0;
  weather.subscribe(() => { changes += 1; });
  return {
    weather,
    asked: () => requests.map(({ key }) => key),
    known: () => [...weather.getSnapshot().keys()],
    changes: () => changes,
    signals: () => requests.map(({ signal }) => signal.aborted),
    tick: (ms) => t.mock.timers.tick(ms),
    pause: () => t.mock.timers.tick(WEATHER_DELAY_MS),
    async answer(body, index = requests.length - 1) {
      requests[index].resolve(body);
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

test("a day is asked for once the traveller stays on it", async (t) => {
  const { weather, asked, known, tick, answer } = setup(t);
  weather.watch([request("a")]);
  tick(WEATHER_DELAY_MS - 1);
  assert.deepEqual(asked(), []);
  tick(1);
  assert.deepEqual(asked(), ["a"]);
  const body = { climate: null };
  await answer(body);
  assert.deepEqual(known(), ["a"]);
  assert.equal(weather.getSnapshot().get("a"), body);
});

test("days that share a request ask once, and what is known or on its way is not asked for again", async (t) => {
  const { weather, asked, pause, answer } = setup(t);
  weather.watch([request("a"), request("a"), request("b")]);
  pause();
  assert.deepEqual(asked(), ["a", "b"]);
  weather.watch([request("b"), request("c")]);
  pause();
  assert.deepEqual(asked(), ["a", "b", "c"]);
  await answer({}, 0);
  weather.watch([request("a")]);
  pause();
  assert.deepEqual(asked(), ["a", "b", "c"]);
});

test("a day that is only passed on the way asks for nothing", (t) => {
  const { weather, asked, tick, pause } = setup(t);
  for (const key of ["a", "b", "c", "d"]) {
    weather.watch([request(key)]);
    tick(100);
  }
  pause();
  assert.deepEqual(asked(), ["d"]);
});

test("a failure stays quiet and is asked for again only when the day comes back", async (t) => {
  const { weather, asked, known, changes, pause, answer } = setup(t);
  weather.watch([request("a")]);
  pause();
  await answer(null);
  assert.deepEqual(known(), []);
  assert.equal(changes(), 0);

  // Still on the same day, also when another one joins it.
  weather.watch([request("a"), request("b")]);
  pause();
  assert.deepEqual(asked(), ["a", "b"]);

  weather.watch([request("b")]);
  weather.watch([request("a")]);
  pause();
  assert.deepEqual(asked(), ["a", "b", "a"]);
});

test("an answer is kept also when its day has left the screen", async (t) => {
  const { weather, known, pause, answer, signals } = setup(t);
  weather.watch([request("a")]);
  pause();
  weather.watch([]);
  assert.deepEqual(signals(), [false]);
  await answer({});
  assert.deepEqual(known(), ["a"]);
});

test("leaving the page takes back what is on its way, and it can be asked for again", async (t) => {
  const { weather, asked, known, signals, pause, answer } = setup(t);
  weather.watch([request("a")]);
  weather.stop();
  pause();
  assert.deepEqual(asked(), []);

  weather.watch([request("a")]);
  pause();
  weather.stop();
  assert.deepEqual(signals(), [true]);
  weather.watch([request("a")]);
  pause();
  assert.deepEqual(asked(), ["a", "a"]);
  // The first one answers after all.
  await answer({ late: true }, 0);
  assert.deepEqual(known(), []);
  await answer({}, 1);
  assert.deepEqual(known(), ["a"]);
});
