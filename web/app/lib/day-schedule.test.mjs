import assert from "node:assert/strict";
import test from "node:test";
import { clockOf, daySchedule, legKey, moveTo, storedMode, summaryOf } from "./day-schedule.ts";

/** Places stand on one line, `km` apart from its start, so distances are easy to read. */
function stop(id, km, overrides = {}) {
  return { id, order: 0, title: null, startTime: null, durationMinutes: 30, travelMode: null, notes: null, place: { id, name: id, category: "historic", latitude: km, longitude: 0 }, ...overrides };
}
const free = (id, overrides = {}) => stop(id, 0, { place: null, title: id, ...overrides });
const tools = {
  minutesOf: (item) => item.durationMinutes ?? 45,
  kmBetween: (from, to) => Math.abs(to.latitude - from.latitude),
};
const leg = (seconds, overrides = {}) => ({
  fromPlaceId: "", toPlaceId: "", requestedMode: null, travelMode: "walk", available: true,
  distanceMeters: 450, durationSeconds: seconds, gapMeters: null, geometry: [], ...overrides,
});
/** Every leg takes ten minutes unless `answers` has its key. */
const plan = (items, answers = {}, otherwise = leg(600)) => daySchedule(items, (key) => answers[key] ?? otherwise, tools);
const times = (rows) => rows.map((row) => row.arrive);

test("the day starts at nine, or at the fixed time of its first item", () => {
  assert.deepEqual(times(plan([stop("a", 0), stop("b", 1)])), [540, 580]);
  assert.deepEqual(times(plan([stop("a", 0, { startTime: "08:15:00" }), stop("b", 1)])), [495, 535]);
  assert.deepEqual(plan([]), []);
});

test("a stay the traveller did not set is an estimate", () => {
  const [own, estimated] = plan([stop("a", 0, { durationMinutes: 20 }), stop("b", 1, { durationMinutes: null })]);

  assert.deepEqual([own.minutes, own.estimated, own.end], [20, false, 560]);
  assert.deepEqual([estimated.minutes, estimated.estimated, estimated.end], [45, true, 615]);
});

test("a fixed time leaves time to spare or shows how late the traveller is", () => {
  const early = plan([stop("a", 0), stop("b", 1, { startTime: "10:30:00" })])[1];
  const late = plan([stop("a", 0), stop("b", 1, { startTime: "09:30:00" })])[1];

  assert.deepEqual([early.arrive, early.wait, early.late], [630, 50, 0]);
  // Being late does not turn back the clock: the stay starts on arrival.
  assert.deepEqual([late.arrive, late.wait, late.late, late.end], [580, 0, 10, 610]);
});

for (const state of ["idle", "pending", "down"]) {
  test(`times after a leg that is ${state} are unknown until the next fixed time`, () => {
    const rows = plan([stop("a", 0), stop("b", 1), free("lunch"), stop("c", 2, { startTime: "13:00:00" }), stop("d", 3)], { [legKey("a", "b", null)]: state });

    assert.deepEqual(times(rows), [540, null, null, 780, 820]);
    assert.deepEqual([rows[1].leg.state, rows[1].leg.minutes, rows[1].leg.metres, rows[1].leg.straightKm], [state, null, null, 1]);
    assert.deepEqual([rows[3].wait, rows[3].late], [0, 0]);
  });
}

test("a fixed time that is certainly missed shows it, also when a leg on the way is unknown", () => {
  const missed = plan([stop("a", 0, { durationMinutes: 300 }), stop("b", 1, { startTime: "10:00:00" }), stop("c", 2)], {}, "down");
  // Free at 14:00 at the earliest, so four hours late at least; when exactly is not known.
  assert.deepEqual([missed[1].arrive, missed[1].late, missed[1].wait, missed[1].end], [null, 240, 0, null]);
  assert.equal(missed[2].arrive, null);
  assert.equal(summaryOf(missed).end, null);

  // Stays after the unknown leg count too: 09:00, 30 minutes, the leg, 30 minutes.
  const later = plan([stop("a", 0), stop("b", 1), stop("c", 2, { startTime: "09:45:00" })], { [legKey("a", "b", null)]: "down" }, leg(0));
  assert.deepEqual([later[2].arrive, later[2].late], [null, 16]);
});

test("a fixed time more than twelve hours back is in the night after", () => {
  const night = plan([stop("a", 0, { startTime: "22:00:00", durationMinutes: 120 }), stop("b", 1, { startTime: "00:30:00" })]);
  assert.deepEqual([night[1].arrive, night[1].wait, night[1].late, night[1].end], [1470, 20, 0, 1500]);

  const after = (startTime) => plan([stop("a", 0, { durationMinutes: 720 }), stop("b", 1, { startTime })])[1];
  assert.deepEqual([after("09:10:00").late, after("09:09:00").late, after("09:09:00").wait], [720, 0, 719]);
});

test("the same place twice in a row takes no time and needs no answer", () => {
  for (const answer of ["idle", "down"]) {
    const [, again] = plan([stop("a", 0), { ...stop("a", 0), id: "a2" }], {}, answer);
    assert.deepEqual([again.leg.state, again.leg.minutes, again.leg.metres, again.arrive], ["ok", 0, 0, 570]);
  }
});

test("a leg the server has no route for is down", () => {
  const rows = plan([stop("a", 0), stop("b", 1)], {}, leg(null, { available: false, distanceMeters: null, travelMode: "walk" }));

  assert.deepEqual([rows[1].leg.state, rows[1].leg.minutes, rows[1].arrive], ["down", null, null]);
});

test("a free item takes its time and does not break the way between two places", () => {
  const rows = plan([free("coffee"), stop("a", 0), free("lunch", { durationMinutes: 60 }), stop("b", 1)]);

  assert.deepEqual(times(rows), [540, 570, 600, 670]);
  assert.deepEqual(rows.map((row) => row.number), [null, 1, null, 2]);
  assert.deepEqual(rows.map((row) => row.leg?.key ?? null), [null, null, null, legKey("a", "b", null)]);
});

test("travel is rounded up to a minute, and between two places it takes at least one", () => {
  const minutesFor = (seconds) => plan([stop("a", 0), stop("b", 1)], {}, leg(seconds))[1].leg.minutes;

  assert.deepEqual([0, 1, 60, 61].map(minutesFor), [1, 1, 1, 2]);
});

test("up to a kilometre and a half is guessed as a walk, and the server's own choice goes before the guess", () => {
  const modeAt = (km, answer) => plan([stop("a", 0), stop("b", km)], {}, answer)[1].leg;

  assert.deepEqual([modeAt(1.5, "idle").mode, modeAt(1.51, "idle").mode], ["walk", "drive"]);
  const answered = modeAt(1.499, leg(600, { travelMode: "drive" }));
  assert.deepEqual([answered.mode, answered.automatic], ["drive", "drive"]);
});

test("the traveller's choice has its own key and knows what the automatic one would be", () => {
  const rows = plan([stop("a", 0), stop("b", 1, { travelMode: "drive" })], { "a>b:drive": leg(120, { travelMode: "drive", requestedMode: "drive", gapMeters: 412 }) }, "idle");

  assert.equal(legKey("a", "b", "drive"), "a>b:drive");
  assert.deepEqual([rows[1].leg.mode, rows[1].leg.automatic, rows[1].leg.minutes, rows[1].leg.gapMetres], ["drive", "walk", 2, 412]);
});

test("choosing what is automatic anyway is stored as no choice", () => {
  assert.equal(storedMode("walk", "walk"), null);
  assert.equal(storedMode("drive", "walk"), "drive");
});

test("the clock goes on after midnight and says so", () => {
  assert.deepEqual(clockOf(545), { time: "09:05", nextDay: false });
  assert.deepEqual(clockOf(1439), { time: "23:59", nextDay: false });
  assert.deepEqual(clockOf(1470), { time: "00:30", nextDay: true });
});

test("a missed fixed time can move to the next five minutes, but not past midnight", () => {
  assert.deepEqual([580, 581, 1435, 1437, 1500].map(moveTo), ["09:40", "09:45", "23:55", null, null]);
});

test("the summary has the end of the day and the travel, once both are known", () => {
  const items = [stop("a", 0), stop("b", 1), stop("c", 2)];

  assert.deepEqual(summaryOf(plan(items)), { end: 650, travelMinutes: 20, travelMetres: 900 });
  assert.deepEqual(summaryOf(plan(items, { [legKey("a", "b", null)]: "pending" })), { end: null, travelMinutes: null, travelMetres: null });
  // A fixed time brings the end of the day back, but not the travel before it.
  const fixed = [items[0], items[1], { ...items[2], startTime: "12:00:00" }];
  assert.deepEqual(summaryOf(plan(fixed, { [legKey("a", "b", null)]: "pending" })), { end: 750, travelMinutes: null, travelMetres: null });
  assert.deepEqual(summaryOf([]), { end: null, travelMinutes: 0, travelMetres: 0 });
});
