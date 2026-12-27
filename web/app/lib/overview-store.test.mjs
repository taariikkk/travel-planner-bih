import assert from "node:assert/strict";
import test from "node:test";
import { createOverview, tripAfter } from "./overview-store.ts";

const TODAY = "2026-12-26";
const day = (dayNumber, date, itemCount = 0) => ({ id: `d${dayNumber}`, dayNumber, date, accommodation: null, items: Array.from({ length: itemCount }, (_, i) => ({ id: `i${i}` })) });
const trip = (id, startDate = "2027-01-08", dayCount = 3) => {
  const dates = Array.from({ length: dayCount }, (_, index) => startDate && new Date(Date.parse(startDate) + index * 86_400_000).toISOString().slice(0, 10));
  return { id, title: id, startDate, endDate: startDate && dates.at(-1), dayCount, days: dates.map((date, index) => day(index + 1, date)), destinations: [] };
};
const summary = ({ id, title, startDate, endDate, dayCount }) => ({ tripId: id, title, startDate, endDate, dayCount, updatedAt: "2026-12-20T10:00:00Z", plannedKm: null, totalKm: 0 });
const answer = (open, trips = [open], more = {}) => ({ today: TODAY, trip: open, trips: trips.filter(Boolean).map(summary), saved: [], totals: { spentKm: 0, plannedKm: 0 }, ...more });
const ok = (data) => ({ ok: true, data });
const failed = (kind) => ({ ok: false, problem: { kind } });

/** Answers only when it is told to, and like fetch it throws once it is aborted. */
function server() {
  const asked = [];
  const wait = (what, signal) => new Promise((resolve, reject) => {
    const call = { what, aborted: false, answer: async (result) => { resolve(result); await settled(); } };
    asked.push(call);
    signal.addEventListener("abort", () => { call.aborted = true; reject(new DOMException("aborted", "AbortError")); });
  });
  return { asked, last: () => asked.at(-1), api: { load: (signal) => wait("overview", signal), loadTrip: (id, signal) => wait(id, signal) } };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

async function opened(open = trip("a"), trips = [open, trip("b", "2027-04-10"), trip("c", null)]) {
  const remote = server();
  const store = createOverview(remote.api);
  store.refresh();
  await remote.last().answer(ok(answer(open, trips)));
  return { remote, store, now: () => store.getSnapshot() };
}

test("which trip stays open after a fresh answer", () => {
  const [a, b, past] = [trip("a"), trip("b", null), trip("past", "2026-12-01")];
  assert.deepEqual(tripAfter(null, answer(a, [a, b])), { id: "a", gone: false });
  assert.deepEqual(tripAfter("b", answer(a, [a, b])), { id: "b", gone: false });
  assert.deepEqual(tripAfter("x", answer(a, [a, b])), { id: "a", gone: true });
  assert.deepEqual(tripAfter("past", answer(a, [a, past])), { id: "a", gone: false }, "a trip that is over makes room for the next one");
  assert.deepEqual(tripAfter("x", answer(null, [past])), { id: null, gone: true });
});

test("opens with the trip of the answer, on its first day or on today", async () => {
  const { now } = await opened();
  assert.equal(now().status, "ready");
  assert.equal(now().trip.id, "a");
  assert.equal(now().dayNumber, 1);
  const { now: onTheWay } = await opened(trip("a", "2026-12-25", 4));
  assert.equal(onTheWay().dayNumber, 2);
});

test("an error can be tried again, and only the answer takes it away", async () => {
  const remote = server();
  const store = createOverview(remote.api);
  store.refresh();
  await remote.last().answer(failed("unknown"));
  assert.equal(store.getSnapshot().status, "error");
  store.refresh();
  assert.deepEqual([store.getSnapshot().status, store.getSnapshot().retrying], ["error", true]);
  await remote.last().answer(ok(answer(null, [])));
  assert.deepEqual([store.getSnapshot().status, store.getSnapshot().retrying, store.getSnapshot().trip], ["ready", false, null]);
});

test("another trip is shown when it has arrived, and the last one asked for wins", async () => {
  const { remote, store, now } = await opened();
  store.open("b");
  assert.deepEqual([now().opening, now().trip.id], ["b", "a"]);
  const late = remote.last();
  store.open("c");
  assert.ok(late.aborted);
  await remote.last().answer(ok(trip("c", null)));
  assert.deepEqual([now().opening, now().trip.id, now().dayNumber], [null, "c", 1]);
});

test("going back to the open trip forgets the other one", async () => {
  const { remote, store, now } = await opened();
  store.open("b");
  store.open("a");
  assert.ok(remote.last().aborted);
  await settled();
  assert.deepEqual([now().opening, now().trip.id], [null, "a"]);
});

test("a trip that does not load leaves the open one, and says so", async () => {
  const { remote, store, now } = await opened();
  store.open("b");
  await remote.last().answer(failed("unknown"));
  assert.deepEqual([now().opening, now().trip.id, now().event.kind], [null, "a", "trip-error"]);
  store.dismiss();
  assert.equal(now().event, null);
});

test("a tab of a trip that was deleted elsewhere goes away", async () => {
  const { remote, store, now } = await opened();
  store.open("b");
  await remote.last().answer(failed("not-found"));
  assert.equal(now().event.kind, "gone");
  assert.equal(remote.last().what, "overview");
  await remote.last().answer(ok(answer(trip("a"), [trip("a"), trip("c", null)])));
  assert.deepEqual([now().trip.id, now().dashboard.trips.length], ["a", 2]);
});

test("a silent refresh keeps the open trip and the chosen day", async () => {
  const { remote, store, now } = await opened();
  store.open("b");
  await remote.last().answer(ok(trip("b", "2027-04-10", 4)));
  store.chooseDay(4);
  store.refresh();
  assert.equal(now().status, "ready");
  await remote.last().answer(ok(answer(trip("a"), [trip("a"), trip("b", "2027-04-10", 4)])));
  assert.equal(remote.last().what, "b", "the answer carries only the nearest trip");
  await remote.last().answer(ok({ ...trip("b", "2027-04-10", 4), title: "renamed" }));
  assert.deepEqual([now().trip.title, now().dayNumber], ["renamed", 4]);
});

test("a day that is no longer there gives way to the first one", async () => {
  const { remote, store, now } = await opened();
  store.chooseDay(3);
  store.refresh();
  await remote.last().answer(ok(answer(trip("a", "2027-01-08", 2))));
  assert.equal(now().dayNumber, 1);
});

test("a deleted trip is replaced by the next one, or by none", async () => {
  const { remote, store, now } = await opened();
  store.refresh();
  await remote.last().answer(ok(answer(trip("b", "2027-04-10"))));
  assert.deepEqual([now().trip.id, now().event.kind], ["b", "gone-next"]);
  store.refresh();
  await remote.last().answer(ok(answer(null, [])));
  assert.deepEqual([now().trip, now().event.kind], [null, "gone"]);
});

test("a refresh that fails changes nothing, except for an expired session", async () => {
  const { remote, store, now } = await opened();
  const before = now();
  store.refresh();
  await remote.last().answer(failed("unknown"));
  assert.deepEqual([now().status, now().trip, now().event], [before.status, before.trip, null]);
  store.refresh();
  await remote.last().answer(failed("session"));
  assert.equal(now().expired, true);
});

test("the answer of a change is shown at once, and an older overview cannot undo it", async () => {
  const { remote, store, now } = await opened();
  store.refresh();
  const old = remote.last();
  store.apply({ ...trip("a"), title: "changed" });
  assert.equal(now().trip.title, "changed");
  assert.ok(old.aborted);
  await remote.last().answer(ok(answer({ ...trip("a"), title: "changed" })));
  assert.equal(now().trip.title, "changed");
});

test("the answer of a change to a trip that is no longer open is left alone", async () => {
  const { remote, store, now } = await opened();
  store.open("b");
  await remote.last().answer(ok(trip("b", "2027-04-10")));
  store.apply({ ...trip("a"), title: "changed" });
  assert.equal(now().trip.id, "b");
});

test("the budget of the server is shown for its trip", async () => {
  const { store, now } = await opened();
  store.applyBudget({ tripId: "a", plannedKm: 800, totalKm: 320 });
  const [first, second] = now().dashboard.trips;
  assert.deepEqual([first.plannedKm, first.totalKm, second.plannedKm], [800, 320, null]);
});

test("a change of the saved places shows at once, and the overview is read again", async () => {
  const { remote, store, now } = await opened();
  store.applySaved(() => [{ id: "s1" }]);
  assert.deepEqual(now().dashboard.saved, [{ id: "s1" }]);
  assert.equal(remote.last().what, "overview");
  await remote.last().answer(ok({ ...now().dashboard, saved: [{ id: "s1" }, { id: "s2" }] }));
  assert.equal(now().dashboard.saved.length, 2);
});

test("a refresh asked for while a trip is on its way waits for it", async () => {
  const { remote, store, now } = await opened();
  store.open("b");
  const opening = remote.last();
  store.refresh();
  assert.equal(opening.aborted, false);
  await opening.answer(ok(trip("b", "2027-04-10")));
  assert.equal(now().trip.id, "b");
  assert.equal(remote.last().what, "overview");
});

test("a refresh that another trip interrupted is made up for", async () => {
  const { remote, store } = await opened();
  store.refresh();
  store.open("b");
  await remote.last().answer(ok(trip("b", "2027-04-10")));
  assert.equal(remote.last().what, "overview");
});

test("nothing is told to a page that was left", async () => {
  const { remote, store } = await opened();
  let told = 0;
  store.subscribe(() => { told += 1; });
  store.refresh();
  store.stop();
  await settled();
  assert.ok(remote.last().aborted);
  assert.equal(told, 0);
});
