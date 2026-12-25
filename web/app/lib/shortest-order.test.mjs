import assert from "node:assert/strict";
import test from "node:test";
import { automaticMode } from "./day-schedule.ts";
import { shortestOrder } from "./shortest-order.ts";

/** Places stand on a plane, in kilometres, so distances are easy to read. */
const tools = { kmBetween: (from, to) => Math.hypot(to.latitude - from.latitude, to.longitude - from.longitude), automaticMode };
const stop = (id, latitude, longitude = 0, overrides = {}) => ({ id, startTime: null, travelMode: null, place: { id: `place-${id}`, latitude, longitude }, ...overrides });
const free = (id) => ({ id, startTime: null, travelMode: null, place: null });
const orderOf = (items) => shortestOrder(items, tools)?.itemIds.join("") ?? null;

/** Written apart from the code under test: 15.6 for a kilometre on foot, 1.3 by car and 2 for getting in and out. */
function effortOf(items) {
  const stops = items.filter((item) => item.place);
  return stops.slice(1).reduce((sum, item, index) => {
    const km = tools.kmBetween(stops[index].place, item.place);
    return sum + ((item.travelMode ?? (km <= 1.5 ? "walk" : "drive")) === "walk" ? km * 15.6 : km * 1.3 + 2);
  }, 0);
}

function* permutations(values) {
  if (values.length === 0) yield [];
  for (const [index, value] of values.entries()) {
    for (const rest of permutations(values.toSpliced(index, 1))) yield [value, ...rest];
  }
}

/** Every order that keeps the first place, the fixed times and the free items where they are. */
function bestByTrying(items) {
  const first = items.findIndex((item) => item.place);
  const slots = items.flatMap((item, index) => (item.place && index !== first && item.startTime === null ? [index] : []));
  let best = Number.POSITIVE_INFINITY;
  for (const order of permutations(slots)) {
    const tried = [...items];
    slots.forEach((slot, index) => { tried[slot] = items[order[index]]; });
    best = Math.min(best, effortOf(tried));
  }
  return best;
}

/** The same numbers in every run (mulberry32). */
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

test("puts places on the way before those behind them", () => {
  assert.equal(orderOf([stop("a", 0), stop("b", 0.9), stop("c", 0.3), stop("d", 0.6)]), "acdb");
});

test("the first place, fixed times and free items stay where they are", () => {
  const items = [free("x"), stop("a", 0), stop("b", 0.9), free("y"), stop("f", 0.6, 0, { startTime: "12:30:00" }), stop("c", 0.3), stop("d", 1.2)];
  const { itemIds } = shortestOrder(items, tools);

  assert.deepEqual([itemIds[0], itemIds[1], itemIds[3], itemIds[4]], ["x", "a", "y", "f"]);
  assert.equal(itemIds.join(""), "xacyfbd");
});

test("tells the way before and after, on foot and by car", () => {
  const { before, after } = shortestOrder([stop("a", 0), stop("b", 1.4), stop("c", 0.2), stop("d", 10, 0, { startTime: "15:00:00" })], tools);
  const rounded = ({ walkKm, driveKm, effort }) => [walkKm, driveKm, effort].map((value) => value.toFixed(2));

  assert.deepEqual(rounded(before), ["2.60", "9.80", "55.30"]);
  assert.deepEqual(rounded(after), ["1.40", "8.60", "35.02"]);
});

test("how the traveller chose to get to a place goes with it", () => {
  // On foot to the far place is worth it only from the near one.
  const items = [stop("a", 0), stop("b", 4, 0, { travelMode: "walk" }), stop("c", 3.5), stop("d", 0.5)];
  assert.ok(Math.abs(shortestOrder(items, tools).after.effort - bestByTrying(items)) < 1e-9);
});

test("offers nothing when there is nothing to swap or nothing to gain", () => {
  assert.equal(orderOf([]), null);
  assert.equal(orderOf([stop("a", 0), stop("b", 5)]), null);
  assert.equal(orderOf([stop("a", 0), stop("b", 5, 0, { startTime: "10:00:00" }), stop("c", 1)]), null);
  assert.equal(orderOf([stop("a", 0), stop("b", 0.1), stop("c", 0.2)]), null);
  // 25 metres less on foot is 0.39: not worth another order.
  assert.equal(orderOf([stop("a", 0), stop("b", 0.05), stop("c", 0.025)]), null);
});

test("the same place twice is no way at all", () => {
  const items = [stop("a", 0), stop("b", 2), stop("c", 0), stop("d", 2)];
  assert.equal(orderOf(items).slice(0, 2), "ac");
});

test("finds the same as trying every order, for 200 random days", () => {
  const random = randomFrom(20261225);
  for (let round = 0; round < 200; round += 1) {
    const spread = random() < 0.5 ? 3 : 20;
    const items = Array.from({ length: 2 + Math.floor(random() * 6) }, (_, index) => {
      if (random() < 0.12) return free(`f${index}`);
      return stop(`p${index}`, random() * spread, random() * spread, {
        startTime: random() < 0.15 ? "12:00:00" : null,
        travelMode: random() < 0.15 ? "walk" : random() < 0.15 ? "drive" : null,
      });
    });
    const now = effortOf(items);
    const best = bestByTrying(items);
    const found = shortestOrder(items, tools);
    if (now - best < 1) {
      assert.equal(found, null, `day ${round} has nothing to gain`);
      continue;
    }
    const ordered = found.itemIds.map((id) => items.find((item) => item.id === id));
    assert.equal(new Set(found.itemIds).size, items.length);
    assert.ok(Math.abs(effortOf(ordered) - best) < 1e-9, `day ${round}: ${effortOf(ordered)} instead of ${best}`);
    assert.ok(Math.abs(found.after.effort - best) < 1e-9 && Math.abs(found.before.effort - now) < 1e-9);
  }
});

test("a full day takes less than 200 ms", () => {
  const random = randomFrom(7);
  const items = Array.from({ length: 15 }, (_, index) => stop(`p${index}`, random() * 10, random() * 10));
  const start = performance.now();
  assert.ok(shortestOrder(items, tools));
  assert.ok(performance.now() - start < 200, `${performance.now() - start} ms`);
});
