import assert from "node:assert/strict";
import test from "node:test";
import { createDayRoutes, legOf, ROUTE_DELAY_MS } from "./day-routes.ts";
import { legKey } from "./day-schedule.ts";

const AB = legKey("a", "b", null);
const BC = legKey("b", "c", null);
const AC = legKey("a", "c", null);
const day = (dayNumber, ...keys) => ({ dayNumber, signature: keys.join(" ") });
const leg = (fromPlaceId, toPlaceId, overrides = {}) => ({
  fromPlaceId, toPlaceId, requestedMode: null, travelMode: "walk", available: true, distanceMeters: 450, durationSeconds: 400, gapMeters: null, geometry: [], ...overrides,
});

/** Stands in for the API. A request waits until it is answered with its legs, or with null when it fails. */
function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const requests = [];
  const routes = createDayRoutes((dayNumber, signal) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    requests.push({ dayNumber, signal, resolve });
  }), legKey);
  return {
    routes,
    requests,
    at: (dayNumber, key) => legOf(routes.getSnapshot(), dayNumber, key),
    pause: () => t.mock.timers.tick(ROUTE_DELAY_MS),
    tick: (ms) => t.mock.timers.tick(ms),
    async answer(legs, request = requests.at(-1)) {
      request.resolve(legs ? { ok: true, data: { dayNumber: request.dayNumber, legs } } : { ok: false });
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

test("a day is asked for once the traveller stays on it", (t) => {
  const { routes, requests, at, tick } = setup(t);

  routes.watch([day(1, AB)]);
  tick(ROUTE_DELAY_MS - 1);
  assert.equal(requests.length, 0);
  assert.equal(at(1, AB), "idle");

  tick(1);
  assert.deepEqual(requests.map((request) => request.dayNumber), [1]);
  assert.equal(at(1, AB), "pending");
});

test("passing five days on the way to the last one asks for one", (t) => {
  const { routes, requests, tick, pause } = setup(t);

  for (const dayNumber of [1, 2, 3, 4, 5]) {
    routes.watch([day(dayNumber, AB)]);
    tick(100);
  }
  pause();

  assert.deepEqual(requests.map((request) => request.dayNumber), [5]);
});

test("every day on screen gets its route, and the one that has it is left alone", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  await answer([leg("a", "b")]);
  routes.watch([day(1, AB), day(2, BC), day(3), day(4, AC)]);
  pause();

  assert.deepEqual(requests.map((request) => request.dayNumber), [1, 2, 4]);
  await answer([leg("b", "c")], requests[1]);
  assert.deepEqual([at(2, BC).available, at(4, AC)], [true, "pending"]);
});

test("a day without a way between two places is never asked for", (t) => {
  const { routes, requests, pause } = setup(t);

  routes.watch([day(1)]);
  pause();

  assert.equal(requests.length, 0);
});

test("the same day is asked for once, however often it is read", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  routes.watch([day(1, AB)]);
  pause();
  await answer([leg("a", "b")]);
  routes.watch([day(2)]);
  routes.watch([day(1, AB)]);
  pause();

  assert.equal(requests.length, 1);
  assert.equal(at(1, AB).durationSeconds, 400);
});

test("known legs stay while the new route is on its way", async (t) => {
  const { routes, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  await answer([leg("a", "b")]);

  routes.watch([day(1, AB, BC)]);
  pause();
  assert.deepEqual([at(1, AB).available, at(1, BC)], [true, "pending"]);

  await answer([leg("a", "b", { durationSeconds: 410 }), leg("b", "c")]);
  assert.deepEqual([at(1, AB).durationSeconds, at(1, BC).available], [410, true]);
});

test("going back to an order whose legs are all known asks for nothing", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB, BC)]);
  pause();
  await answer([leg("a", "b"), leg("b", "c")]);
  routes.watch([day(1, AC)]);
  pause();
  await answer([leg("a", "c")]);

  routes.watch([day(1, AB, BC)]);
  pause();

  assert.equal(requests.length, 2);
  assert.equal(at(1, BC).available, true);
});

test("the answer for an earlier order is dropped", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  routes.watch([day(1, AC)]);
  pause();

  assert.equal(requests[0].signal.aborted, true);
  await answer([leg("a", "b")], requests[0]);
  assert.deepEqual([at(1, AB), at(1, AC)], ["idle", "pending"]);

  await answer([leg("a", "c")], requests[1]);
  assert.equal(at(1, AC).available, true);
});

test("a day that was left keeps its answer", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  routes.watch([day(2, BC)]);
  pause();

  await answer([leg("b", "c")], requests[1]);
  await answer([leg("a", "b")], requests[0]);

  assert.deepEqual([at(1, AB).available, at(2, BC).available], [true, true]);
});

test("a failure is shown and waits for the traveller to try again", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  await answer(null);
  assert.equal(at(1, AB), "down");
  routes.watch([day(1, AB)]);
  pause();
  assert.equal(requests.length, 1);

  routes.retry(1);
  assert.deepEqual([requests.length, at(1, AB)], [2, "pending"]);
  await answer([leg("a", "b")]);
  assert.equal(at(1, AB).available, true);
});

test("a leg that Mapbox had no route for can be asked for again", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB, BC)]);
  pause();
  await answer([leg("a", "b"), leg("b", "c", { available: false, distanceMeters: null, durationSeconds: null, geometry: null })]);
  assert.deepEqual([at(1, AB).available, at(1, BC)], [true, "down"]);
  routes.watch([day(1, AB, BC)]);
  pause();
  assert.equal(requests.length, 1);

  routes.retry(1);
  await answer([leg("a", "b"), leg("b", "c")]);
  assert.equal(at(1, BC).available, true);
});

test("an answer without the expected leg is a failure, not a reason to keep asking", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  // The day was changed in another tab, so the server knows another order.
  routes.watch([day(1, AB)]);
  pause();
  await answer([leg("a", "c")]);
  routes.watch([day(1, AB)]);
  pause();

  assert.equal(at(1, AB), "down");
  assert.equal(requests.length, 1);
});

test("nothing is asked for while an item is held or a change is being saved, and what is shown stays", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  await answer([leg("a", "b")]);
  routes.watch([day(1, AB, BC)]);
  routes.watch(null);
  pause();

  assert.equal(requests.length, 1);
  assert.deepEqual([at(1, AB).available, at(1, BC)], [true, "idle"]);

  routes.watch([day(1, AB, BC)]);
  pause();
  assert.equal(requests.length, 2);
});

test("trying again during a pause waits for its end", async (t) => {
  const { routes, requests, at, pause, answer } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  await answer(null);
  routes.watch(null);
  routes.retry(1);
  assert.deepEqual([requests.length, at(1, AB)], [1, "idle"]);

  routes.watch([day(1, AB)]);
  pause();
  assert.equal(requests.length, 2);
});

test("stopping cancels everything, and the page can start again", async (t) => {
  const { routes, requests, at, pause } = setup(t);
  routes.watch([day(1, AB)]);
  pause();
  routes.watch([day(2, BC)]);
  routes.stop();
  pause();
  assert.deepEqual([requests.length, requests[0].signal.aborted, at(1, AB)], [1, true, "idle"]);

  routes.watch([day(1, AB)]);
  pause();
  assert.equal(requests.length, 2);
});

test("listeners hear about every change until they leave", async (t) => {
  const { routes, pause, answer } = setup(t);
  let count = 0;
  const leave = routes.subscribe(() => { count += 1; });
  routes.watch([day(1, AB)]);
  pause();
  await answer([leg("a", "b")]);
  assert.equal(count, 2);

  leave();
  routes.watch([day(1, AC)]);
  pause();
  assert.equal(count, 2);
});
