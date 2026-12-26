import assert from "node:assert/strict";
import test from "node:test";
import { createItinerarySync, detailsOf, EDIT_DELAY_MS, itineraryRequest } from "./itinerary-sync.ts";

const NO_DETAILS = { title: null, startTime: null, durationMinutes: null, travelMode: null, notes: null };

function place(id) {
  return { id, name: id.toUpperCase(), category: "attraction", latitude: 43.3, longitude: 17.8 };
}

/** A trip as the API answers it. Each day is a list of item ids or whole items. */
function trip(...days) {
  return {
    id: "trip", title: "Hercegovina", startDate: null, endDate: null, dayCount: days.length, travelers: 2, destinations: [],
    createdAt: "2027-05-01T10:00:00Z", updatedAt: "2027-05-01T10:00:00Z",
    days: days.map((items, index) => ({
      id: `day-${index + 1}`, dayNumber: index + 1, date: null, accommodation: null,
      items: items.map((item) => (typeof item === "string" ? { id: item, ...NO_DETAILS, place: place(`place-${item}`) } : item)).map((item, order) => ({ ...item, order })),
    })),
  };
}

/**
 * Stands in for the API: it keeps its own trip, answers like the real endpoints, gives new items their own ids
 * and trims notes. Requests wait until `answer()`; `fail` makes the next one fail.
 */
function server(initial) {
  let state = initial;
  let count = 0;
  const waiting = [];
  const requests = [];
  let failure = null;
  const days = (edit) => { state = { ...state, days: state.days.map((day) => ({ ...day, items: edit([...day.items], day.dayNumber).map((item, order) => ({ ...item, order })) })) }; };
  const find = (id) => state.days.flatMap((day) => day.items).find((item) => item.id === id);

  function run(request) {
    if (failure) {
      const problem = failure;
      failure = null;
      return { ok: false, problem };
    }
    if (request.kind === "order") {
      const now = state.days.find((day) => day.dayNumber === request.dayNumber)?.items.map((item) => item.id);
      if (!now) return { ok: false, problem: { kind: "day-not-found" } };
      if (now.length !== request.itemIds.length || !now.every((id) => request.itemIds.includes(id))) return { ok: false, problem: { kind: "stale-itinerary" } };
      days((items, dayNumber) => (dayNumber === request.dayNumber ? request.itemIds.map((id) => items.find((item) => item.id === id)) : items));
      return { ok: true, data: state };
    }
    if (request.kind === "nights") {
      if (request.nights.some((night) => !state.days[night.dayNumber - 1])) return { ok: false, problem: { kind: "day-not-found" } };
      state = { ...state, days: state.days.map((day) => ({ ...day, ...request.nights.find((night) => night.dayNumber === day.dayNumber) })) };
      return { ok: true, data: state };
    }
    if (request.kind !== "add" && !find(request.itemId)) return { ok: false, problem: { kind: "item-not-found" } };
    const insert = (item) => days((items, dayNumber) => {
      if (dayNumber === request.dayNumber) items.splice(request.position ?? items.length, 0, item);
      return items;
    });
    if (request.kind === "add") insert({ id: `server-${count += 1}`, ...request.details, place: request.place });
    if (request.kind === "remove") days((items) => items.filter((item) => item.id !== request.itemId));
    if (request.kind === "update") days((items) => items.map((item) => (item.id === request.itemId ? { ...item, ...request.details, notes: request.details.notes?.trim() || null } : item)));
    if (request.kind === "move") {
      const item = find(request.itemId);
      days((items) => items.filter((other) => other !== item));
      insert(item);
    }
    return { ok: true, data: state };
  }

  return {
    requests,
    api: {
      send(request) {
        requests.push(request);
        return new Promise((resolve) => waiting.push(() => resolve(run(request))));
      },
      reload() {
        requests.push({ kind: "reload" });
        return new Promise((resolve) => waiting.push(() => {
          const problem = failure;
          failure = null;
          resolve(problem ? { ok: false, problem } : { ok: true, data: state });
        }));
      },
    },
    /** Answers the oldest request and lets the queue move on. */
    async answer() {
      const respond = waiting.shift();
      assert.ok(respond, "no request is waiting");
      respond();
      await new Promise((resolve) => setImmediate(resolve));
    },
    waiting: () => waiting.length,
    fail(kind) { failure = { kind }; },
    /** Another tab changes the trip. */
    replace(next) { state = next; },
    layout: () => layout(state),
  };
}

const layout = (value) => value.days.map((day) => [...day.items].sort((left, right) => left.order - right.order).map((item) => item.id));
const shown = (sync) => layout(sync.getSnapshot().trip);
const itemOf = (sync, id) => sync.getSnapshot().trip.days.flatMap((day) => day.items).find((item) => item.id === id);
const problemOf = (sync) => sync.getSnapshot().problem?.kind ?? null;

function open(...days) {
  const backend = server(trip(...days));
  return { backend, sync: createItinerarySync(trip(...days), backend.api) };
}

/** Freezes the clock for tests about typing. */
function withTimers(name, run) {
  test(name, async (context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    await run(context.mock.timers);
  });
}

test("detailsOf sends the whole item, with the time in minutes", () => {
  const lunch = { id: "a", order: 0, title: null, place: place("p"), startTime: "12:30:00", durationMinutes: 45, travelMode: "walk", notes: "Karte" };
  assert.deepEqual(detailsOf(lunch), { title: null, startTime: "12:30", durationMinutes: 45, travelMode: "walk", notes: "Karte" });
});

test("a change shows at once and the server hears about one at a time", async () => {
  const { backend, sync } = open(["a", "b"], ["c"]);
  sync.move("a", 2, 0);
  sync.remove("b");
  assert.deepEqual(shown(sync), [[], ["a", "c"]]);
  assert.equal(backend.requests.length, 1);
  assert.equal(sync.getSnapshot().saving, true);
  await backend.answer();
  assert.deepEqual(backend.requests[1], { kind: "remove", itemId: "b" });
  assert.deepEqual(shown(sync), [[], ["a", "c"]]);
  await backend.answer();
  assert.equal(sync.getSnapshot().saving, false);
  assert.deepEqual(backend.layout(), [[], ["a", "c"]]);
});

test("moving counts the position without the item itself, within and between days", () => {
  const { sync } = open(["a", "b", "c"], ["d"]);
  sync.move("a", 1, 2);
  assert.deepEqual(shown(sync), [["b", "c", "a"], ["d"]]);
  sync.move("c", 2, 1);
  assert.deepEqual(shown(sync), [["b", "a"], ["d", "c"]]);
  assert.deepEqual(sync.getSnapshot().trip.days.map((day) => day.items.map((item) => item.order)), [[0, 1], [0, 1]]);
});

test("moving an item to where it already is does nothing", () => {
  const { backend, sync } = open(["a", "b"]);
  sync.move("b", 1, 1);
  assert.equal(backend.requests.length, 0);
  assert.equal(sync.getSnapshot().undo, null);
});

test("a new item keeps its id on screen after the server names it, and later changes reach the right item", async () => {
  const { backend, sync } = open(["a"]);
  const id = sync.add({ dayNumber: 1, position: 0, place: place("bridge") });
  sync.move(id, 1, 1);
  assert.deepEqual(shown(sync), [["a", id]]);
  assert.deepEqual(backend.requests[0], { kind: "add", itemId: id, dayNumber: 1, position: 0, place: place("bridge"), details: NO_DETAILS });
  await backend.answer();
  assert.deepEqual(shown(sync), [["a", id]]);
  assert.deepEqual(backend.requests[1], { kind: "move", itemId: "server-1", dayNumber: 1, position: 1 });
  await backend.answer();
  assert.deepEqual(backend.layout(), [["a", "server-1"]]);
  assert.deepEqual(shown(sync), [["a", id]]);
});

test("a free item is added with its title and no place", async () => {
  const { backend, sync } = open([]);
  const id = sync.add({ dayNumber: 1, position: null, title: "Ručak" });
  assert.equal(itemOf(sync, id).title, "Ručak");
  assert.equal(itemOf(sync, id).place, null);
  assert.deepEqual(backend.requests[0], { kind: "add", itemId: id, dayNumber: 1, position: null, place: null, details: { ...NO_DETAILS, title: "Ručak" } });
});

test("two places added in a row both arrive, in order", async () => {
  const { backend, sync } = open(["a"]);
  const first = sync.add({ dayNumber: 1, position: 1, place: place("one") });
  const second = sync.add({ dayNumber: 1, position: 2, place: place("two") });
  assert.notEqual(first, second);
  await backend.answer();
  assert.deepEqual(shown(sync), [["a", first, second]]);
  await backend.answer();
  assert.deepEqual(shown(sync), [["a", first, second]]);
  assert.deepEqual(backend.layout(), [["a", "server-1", "server-2"]]);
});

test("the new item is found even when another tab added one at the same time", async () => {
  const { backend, sync } = open(["a"]);
  const id = sync.add({ dayNumber: 1, position: null, place: place("mine") });
  backend.replace(trip(["a", "other"]));
  await backend.answer();
  assert.deepEqual(shown(sync), [["a", "other", id]]);
  assert.equal(itemOf(sync, id).place.id, "mine");
});

test("undoing a removal puts the same item back with everything it had", async () => {
  const lunch = { id: "a", title: null, startTime: "12:30:00", durationMinutes: 45, travelMode: "walk", notes: "Karte", place: place("p") };
  const { backend, sync } = open([lunch, "b"]);
  sync.remove("a");
  const { undo } = sync.getSnapshot();
  assert.equal(undo.kind, "remove");
  assert.equal(undo.item.id, "a");
  sync.undo(undo.id);
  assert.deepEqual(shown(sync), [["a", "b"]]);
  await backend.answer();
  await backend.answer();
  assert.deepEqual(backend.requests[1], {
    kind: "add", itemId: "a", dayNumber: 1, position: 0, place: place("p"),
    details: { title: null, startTime: "12:30", durationMinutes: 45, travelMode: "walk", notes: "Karte" },
  });
  assert.deepEqual(backend.layout(), [["server-1", "b"]]);
  assert.deepEqual(shown(sync), [["a", "b"]]);
  // The restored item has a new id on the server, and changes still find it.
  sync.move("a", 1, 1);
  assert.equal(backend.requests[2].itemId, "server-1");
});

test("undoing a move goes back to the day and place it came from", async () => {
  const { backend, sync } = open(["a", "b", "c"], ["d"]);
  sync.move("b", 2, 0);
  const { undo } = sync.getSnapshot();
  assert.deepEqual([undo.kind, undo.dayNumber, undo.position], ["move", 2, 0]);
  assert.equal(sync.undo(undo.id), undo);
  assert.deepEqual(shown(sync), [["a", "b", "c"], ["d"]]);
  assert.equal(sync.getSnapshot().undo, null);
  await backend.answer();
  await backend.answer();
  assert.deepEqual(backend.layout(), [["a", "b", "c"], ["d"]]);
});

test("undo lasts until the next change, and an old message cannot undo a newer one", () => {
  const { backend, sync } = open(["a", "b", "c"]);
  sync.remove("a");
  const old = sync.getSnapshot().undo;
  sync.remove("b");
  const current = sync.getSnapshot().undo;
  sync.undo(old.id);
  assert.deepEqual(shown(sync), [["c"]]);
  assert.equal(sync.getSnapshot().undo, current);
  sync.add({ dayNumber: 1, position: null, title: "Kafa" });
  assert.equal(sync.getSnapshot().undo, null);
  sync.undo(current.id);
  assert.equal(shown(sync)[0].length, 2);
  assert.equal(backend.requests.length, 1);
});

test("a quiet removal takes back what was just added and offers no undo", async () => {
  const { backend, sync } = open(["a"]);
  const id = sync.add({ dayNumber: 1, position: null, place: place("wrong") });
  sync.takeBack(id);
  assert.deepEqual(shown(sync), [["a"]]);
  assert.equal(sync.getSnapshot().undo, null);
  await backend.answer();
  await backend.answer();
  assert.deepEqual(backend.layout(), [["a"]]);
});

withTimers("typing shows at once and goes out as one request once it stops", async (timers) => {
  const { backend, sync } = open(["a"]);
  sync.edit("a", { ...NO_DETAILS, notes: "K" });
  timers.tick(EDIT_DELAY_MS - 1);
  sync.edit("a", { ...NO_DETAILS, notes: "Karte" });
  timers.tick(EDIT_DELAY_MS - 1);
  assert.equal(itemOf(sync, "a").notes, "Karte");
  assert.equal(backend.requests.length, 0);
  assert.equal(sync.getSnapshot().saving, true);
  timers.tick(1);
  assert.deepEqual(backend.requests, [{ kind: "update", itemId: "a", details: { ...NO_DETAILS, notes: "Karte" } }]);
});

withTimers("closing the editor, editing another item and any other change send what was typed first", async () => {
  const { backend, sync } = open(["a", "b"]);
  sync.edit("a", { ...NO_DETAILS, notes: "one" });
  sync.release();
  assert.equal(backend.requests.length, 1);
  sync.edit("a", { ...NO_DETAILS, notes: "two" });
  sync.edit("b", { ...NO_DETAILS, notes: "three" });
  sync.remove("a");
  await backend.answer();
  await backend.answer();
  await backend.answer();
  await backend.answer();
  assert.deepEqual(backend.requests.map(({ kind, itemId, details }) => [kind, itemId, details?.notes]), [
    ["update", "a", "one"], ["update", "a", "two"], ["update", "b", "three"], ["remove", "a", undefined],
  ]);
});

withTimers("an edit that ends where it began is not sent", () => {
  const { backend, sync } = open([{ id: "a", ...NO_DETAILS, startTime: "09:30:00", place: place("p") }]);
  sync.edit("a", { ...NO_DETAILS, startTime: "09:45" });
  sync.edit("a", { ...NO_DETAILS, startTime: "09:30" });
  sync.release();
  assert.equal(backend.requests.length, 0);
  assert.equal(sync.getSnapshot().saving, false);
});

withTimers("an answer that arrives while typing keeps what is typed", async () => {
  const { backend, sync } = open(["a", "b"]);
  sync.move("b", 1, 0);
  sync.edit("a", { ...NO_DETAILS, notes: "Ponesi" });
  await backend.answer();
  assert.equal(itemOf(sync, "a").notes, "Ponesi");
  assert.deepEqual(shown(sync), [["b", "a"]]);
});

test("a failed change goes back alone; what came after it stays and is still sent", async () => {
  const { backend, sync } = open(["a", "b"], ["c"]);
  sync.move("a", 2, 0);
  sync.remove("b");
  backend.fail("unknown");
  await backend.answer();
  assert.deepEqual(shown(sync), [["a"], ["c"]]);
  assert.equal(problemOf(sync), "unknown");
  assert.equal(sync.getSnapshot().undo, null);
  await backend.answer();
  assert.deepEqual(backend.layout(), [["a"], ["c"]]);
});

test("changes to an item that was never added are dropped, not sent", async () => {
  const { backend, sync } = open(["a"]);
  const id = sync.add({ dayNumber: 1, position: null, place: place("gone") });
  sync.move(id, 1, 0);
  sync.remove("a");
  backend.fail("place-not-found");
  await backend.answer();
  assert.deepEqual(shown(sync), [[]]);
  assert.equal(problemOf(sync), "place-not-found");
  assert.deepEqual(backend.requests[1], { kind: "remove", itemId: "a" });
});

for (const kind of ["stale-itinerary", "day-not-found", "item-not-found"]) {
  test(`${kind} loads the trip again and says why`, async () => {
    const { backend, sync } = open(["a", "b"], ["c"]);
    sync.move("a", 2, 0);
    sync.move("b", 2, 0);
    backend.replace(trip(["b", "new"]));
    backend.fail(kind);
    await backend.answer();
    assert.deepEqual(backend.requests.map((request) => request.kind), ["move", "reload"]);
    await backend.answer();
    assert.deepEqual(shown(sync), [["b", "new"]]);
    assert.equal(problemOf(sync), "stale-itinerary");
    assert.equal(sync.getSnapshot().saving, false);
    assert.equal(backend.waiting(), 0);
  });
}

test("removing what another tab already removed only refreshes the trip", async () => {
  const { backend, sync } = open(["a", "b"]);
  sync.remove("a");
  backend.replace(trip(["b", "new"]));
  await backend.answer();
  await backend.answer();
  assert.deepEqual(shown(sync), [["b", "new"]]);
  assert.equal(problemOf(sync), null);
});

test("a trip that cannot be loaded again says so and keeps the last known state", async () => {
  const { backend, sync } = open(["a", "b"]);
  sync.move("a", 1, 1);
  backend.fail("stale-itinerary");
  await backend.answer();
  backend.fail("not-found");
  await backend.answer();
  assert.equal(problemOf(sync), "not-found");
  assert.deepEqual(shown(sync), [["a", "b"]]);
});

for (const kind of ["session", "not-found"]) {
  test(`${kind} stops the queue`, async () => {
    const { backend, sync } = open(["a", "b"]);
    sync.remove("a");
    sync.remove("b");
    backend.fail(kind);
    await backend.answer();
    assert.equal(problemOf(sync), kind);
    assert.equal(backend.requests.length, 1);
    assert.equal(sync.getSnapshot().saving, false);
  });
}

test("a position past the end of a day that got shorter elsewhere becomes the end", async () => {
  const { backend, sync } = open(["a"], ["b", "c", "d"]);
  sync.remove("d");
  sync.move("a", 2, 2);
  backend.replace(trip(["a"], ["d"]));
  await backend.answer();
  assert.deepEqual(backend.requests[1], { kind: "move", itemId: "a", dayNumber: 2, position: 0 });
});

test("the next change clears the last problem, and it can be dismissed", async () => {
  const { backend, sync } = open(["a", "b"]);
  sync.remove("a");
  backend.fail("unknown");
  await backend.answer();
  sync.dismissProblem();
  assert.equal(problemOf(sync), null);
  sync.remove("a");
  backend.fail("unknown");
  await backend.answer();
  sync.remove("b");
  assert.equal(problemOf(sync), null);
});

test("settled waits for every change, and replace shows the trip saved elsewhere", async () => {
  const { backend, sync } = open(["a"]);
  const id = sync.add({ dayNumber: 1, position: null, place: place("bridge") });
  sync.edit("a", { ...NO_DETAILS, notes: "Karte" });
  let done = false;
  const settled = sync.settled().then(() => { done = true; });
  await backend.answer();
  assert.equal(done, false);
  await backend.answer();
  await settled;
  assert.equal(done, true);
  // Items keep the ids the screen knows them by.
  sync.replace({ ...trip(["a", "server-1"], []), title: "Novi naslov" });
  assert.deepEqual(shown(sync), [["a", id], []]);
  assert.equal(sync.getSnapshot().trip.title, "Novi naslov");
  assert.equal(sync.getSnapshot().undo, null);
  await sync.settled();
});

test("subscribers hear every change and the snapshot stays the same in between", async () => {
  const { backend, sync } = open(["a"]);
  let calls = 0;
  const unsubscribe = sync.subscribe(() => { calls += 1; });
  const before = sync.getSnapshot();
  assert.equal(sync.getSnapshot(), before);
  sync.remove("a");
  assert.equal(calls, 1);
  assert.notEqual(sync.getSnapshot(), before);
  unsubscribe();
  await backend.answer();
  assert.equal(calls, 1);
});

test("a change made while an answer is being announced still waits its turn", async () => {
  const { backend, sync } = open(["a", "b", "c"]);
  sync.remove("a");
  const unsubscribe = sync.subscribe(() => {
    unsubscribe();
    sync.remove("b");
    sync.remove("c");
  });
  await backend.answer();
  assert.equal(backend.waiting(), 1);
  await backend.answer();
  assert.equal(backend.waiting(), 1);
  await backend.answer();
  assert.deepEqual(backend.layout(), [[]]);
  assert.equal(backend.requests.length, 3);
});

test("a new order of a day shows at once and can be undone", async () => {
  const { backend, sync } = open(["a", "b", "c"], ["d"]);
  sync.reorder(1, ["a", "c", "b"]);
  assert.deepEqual(shown(sync), [["a", "c", "b"], ["d"]]);
  assert.deepEqual(backend.requests[0], { kind: "order", dayNumber: 1, itemIds: ["a", "c", "b"] });
  await backend.answer();
  const { undo } = sync.getSnapshot();
  assert.deepEqual([undo.kind, undo.dayNumber, undo.fromDay], ["order", 1, 1]);

  assert.equal(sync.undo(undo.id), undo);
  assert.deepEqual(shown(sync), [["a", "b", "c"], ["d"]]);
  await backend.answer();
  assert.deepEqual(backend.layout(), [["a", "b", "c"], ["d"]]);
});

test("the order a day already has is not sent", () => {
  const { backend, sync } = open(["a", "b"]);
  sync.reorder(1, ["a", "b"]);
  sync.reorder(7, ["a", "b"]);
  assert.equal(backend.requests.length, 0);
  assert.equal(sync.getSnapshot().undo, null);
});

test("a new order names a just added item as the server does", async () => {
  const { backend, sync } = open(["a", "b"]);
  const id = sync.add({ dayNumber: 1, position: null, place: place("bridge") });
  sync.reorder(1, [id, "a", "b"]);
  await backend.answer();
  assert.deepEqual(backend.requests[1], { kind: "order", dayNumber: 1, itemIds: ["server-1", "a", "b"] });
  await backend.answer();
  assert.deepEqual(shown(sync), [[id, "a", "b"]]);
});

test("a new order goes on without an item that was never added, and with one whose removal failed", async () => {
  const { backend, sync } = open(["a", "b", "c"]);
  const id = sync.add({ dayNumber: 1, position: null, place: place("bridge") });
  sync.reorder(1, ["b", id, "a", "c"]);
  backend.fail("place-not-found");
  await backend.answer();
  assert.deepEqual(backend.requests[1].itemIds, ["b", "a", "c"]);
  await backend.answer();
  assert.deepEqual(shown(sync), [["b", "a", "c"]]);

  sync.remove("b");
  sync.reorder(1, ["c", "a"]);
  backend.fail("unknown");
  await backend.answer();
  assert.deepEqual(backend.requests[3].itemIds, ["c", "a", "b"]);
  await backend.answer();
  assert.deepEqual(shown(sync), [["c", "a", "b"]]);
});

test("a new order of a day that changed elsewhere loads the trip again", async () => {
  const { backend, sync } = open(["a", "b", "c"]);
  backend.replace(trip(["a", "b", "c", "x"]));
  sync.reorder(1, ["c", "b", "a"]);
  await backend.answer();
  await backend.answer();
  assert.deepEqual(shown(sync), [["a", "b", "c", "x"]]);
  assert.equal(problemOf(sync), "stale-itinerary");
  assert.equal(sync.getSnapshot().undo, null);
});

test("each change has its own request", () => {
  const place = { id: "p", name: "Bridge", category: "historic", latitude: 43.3, longitude: 17.8 };
  const details = { title: null, startTime: "12:30", durationMinutes: 45, travelMode: "walk", notes: "Tickets" };
  assert.deepEqual(itineraryRequest({ kind: "add", itemId: "new-1", dayNumber: 2, position: 0, place, details }),
    { method: "POST", path: "/days/2/items", body: { ...details, placeId: "p", position: 0 } });
  assert.deepEqual(itineraryRequest({ kind: "add", itemId: "new-1", dayNumber: 2, position: null, place: null, details: { ...details, title: "Lunch" } }),
    { method: "POST", path: "/days/2/items", body: { ...details, title: "Lunch", placeId: null, position: null } });
  assert.deepEqual(itineraryRequest({ kind: "update", itemId: "a/b", details }), { method: "PUT", path: "/items/a%2Fb", body: details });
  assert.deepEqual(itineraryRequest({ kind: "move", itemId: "a", dayNumber: 3, position: 1 }),
    { method: "POST", path: "/items/a/move", body: { dayNumber: 3, position: 1 } });
  assert.deepEqual(itineraryRequest({ kind: "remove", itemId: "a" }), { method: "DELETE", path: "/items/a" });
  assert.deepEqual(itineraryRequest({ kind: "nights", nights: [{ dayNumber: 2, accommodation: hotel("h") }, { dayNumber: 3, accommodation: null }] }),
    { method: "PUT", path: "/nights", body: { nights: [{ dayNumber: 2, accommodationId: "h" }, { dayNumber: 3, accommodationId: null }] } });
  assert.deepEqual(itineraryRequest({ kind: "order", dayNumber: 2, itemIds: ["b", "a"] }), { method: "PUT", path: "/days/2/order", body: { itemIds: ["b", "a"] } });
});

/* ---------- Where the nights are spent ---------- */

const hotel = (id) => ({ id, name: `Hotel ${id}`, type: "hotel", latitude: 43.8, longitude: 18.4 });
const night = (dayNumber, id) => ({ dayNumber, accommodation: id && hotel(id) });
const beds = (sync) => sync.getSnapshot().trip.days.map((day) => day.accommodation?.id ?? null);

test("a hotel shows at once on its nights and can be undone, also where it took the place of others", async () => {
  const { backend, sync } = open(["a"], [], [], []);
  sync.setNights([night(1, "old"), night(2, "old")]);
  await backend.answer();

  const chosen = [night(2, "new"), night(3, "new")];
  sync.setNights(chosen);
  assert.deepEqual(beds(sync), ["old", "new", "new", null]);
  assert.deepEqual(backend.requests[1], { kind: "nights", nights: chosen });
  await backend.answer();

  const { undo, saving } = sync.getSnapshot();
  assert.deepEqual([undo.kind, undo.fromDay, undo.nights, saving], ["nights", 2, chosen, false]);
  assert.equal(sync.undo(undo.id), undo);
  assert.deepEqual(beds(sync), ["old", "old", null, null]);
  await backend.answer();
  assert.deepEqual(beds(sync), ["old", "old", null, null]);
  assert.equal(sync.getSnapshot().undo, null);
  // The plan of the day has nothing to do with it.
  assert.deepEqual(shown(sync), [["a"], [], [], []]);
});

test("nights that stay as they are are not sent", () => {
  const { backend, sync } = open([], []);
  sync.setNights([night(1, null), night(2, null)]);
  sync.setNights([]);
  assert.equal(backend.requests.length, 0);
  assert.equal(sync.getSnapshot().undo, null);
});

test("a hotel that no longer exists goes back alone, and a day that is gone loads the trip again", async () => {
  const { backend, sync } = open(["a", "b"], []);
  sync.setNights([night(1, "gone")]);
  sync.move("a", 1, 1);
  backend.fail("accommodation-not-found");
  await backend.answer();
  assert.deepEqual([beds(sync), shown(sync), problemOf(sync)], [[null, null], [["b", "a"], []], "accommodation-not-found"]);
  await backend.answer();

  backend.replace(trip(["a", "b"]));
  sync.setNights([night(2, "h")]);
  await backend.answer();
  await backend.answer();
  assert.deepEqual([beds(sync), problemOf(sync)], [[null], "stale-itinerary"]);
});
