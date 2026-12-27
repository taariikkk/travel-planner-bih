import assert from "node:assert/strict";
import test from "node:test";
import { createPlaceAdder } from "./place-adder.ts";

const LOST = { ok: false, problem: { kind: "unknown" } };
const item = (id, placeId) => ({ id, place: placeId && { id: placeId } });
const trip = (...items) => ({ id: "t1", days: [{ dayNumber: 1, items: [] }, { dayNumber: 2, items }] });

/** A server with one trip. `lose` says for each next POST whether it "arrives" with its answer lost, or is "dropped". */
function setup(first = trip()) {
  const server = { trip: first, sent: 0, reads: 0, lose: [], offline: false, answer: null };
  const add = createPlaceAdder({
    async read() {
      server.reads += 1;
      return server.offline ? LOST : { ok: true, data: structuredClone(server.trip) };
    },
    async send(tripId, dayNumber, placeId) {
      server.sent += 1;
      if (server.answer) return server.answer;
      const fate = server.lose.shift();
      if (fate === "dropped") return LOST;
      server.trip.days[dayNumber - 1].items.push(item(`new-${server.sent}`, placeId));
      return fate === "arrives" ? LOST : { ok: true, data: structuredClone(server.trip) };
    },
  });
  const planned = () => server.trip.days[1].items.length;
  return { server, add, planned };
}

test("the answer says which item is new, also when the same place is already in the day", async () => {
  const { server, add } = setup(trip(item("old", "kravica")));
  const answer = await add(structuredClone(server.trip), 2, "kravica");
  assert.equal(answer.ok, true);
  assert.equal(answer.itemId, "new-1");
  assert.equal(server.reads, 0);
});

test("a lost answer is looked up in the trip, so nothing is sent twice", async () => {
  const { server, add, planned } = setup();
  server.lose = ["arrives"];
  const answer = await add(trip(), 2, "kravica");
  assert.deepEqual([answer.ok, answer.itemId, server.sent, planned()], [true, "new-1", 1, 1]);
});

test("a place that never arrived is a failure, and the next try sends it", async () => {
  const { server, add, planned } = setup();
  server.lose = ["dropped"];
  assert.deepEqual(await add(trip(), 2, "kravica"), { ok: false, problem: { kind: "unknown" } });
  assert.equal((await add(trip(), 2, "kravica")).ok, true);
  assert.equal(planned(), 1);
});

test("while the server cannot be asked it is unsure, and the next try looks before it sends", async () => {
  const { server, add, planned } = setup();
  server.lose = ["arrives"];
  server.offline = true;
  assert.deepEqual(await add(trip(), 2, "kravica"), { ok: false, problem: { kind: "unsure" } });
  assert.deepEqual(await add(trip(), 2, "kravica"), { ok: false, problem: { kind: "unsure" } });
  assert.equal(server.sent, 1);
  server.offline = false;
  const answer = await add(trip(), 2, "kravica");
  assert.deepEqual([answer.ok, answer.itemId, server.sent, planned()], [true, "new-1", 1, 1]);
});

test("an unsure place does not stand in the way of another one, and is still looked up later", async () => {
  const { server, add, planned } = setup();
  server.lose = ["dropped"];
  server.offline = true;
  await add(trip(), 2, "kravica");
  server.offline = false;
  assert.equal((await add(trip(), 2, "blagaj")).itemId, "new-2");
  assert.equal((await add(trip(), 2, "kravica")).itemId, "new-3");
  assert.equal(planned(), 2);
});

test("a refusal is passed on as it is", async () => {
  const { server, add } = setup();
  server.answer = { ok: false, problem: { kind: "item-limit" } };
  assert.deepEqual(await add(trip(), 2, "kravica"), server.answer);
  assert.equal(server.reads, 0);
});

test("a trip that is gone when the lost answer is looked up is gone", async () => {
  const gone = { ok: false, problem: { kind: "not-found" } };
  const add = createPlaceAdder({ read: async () => gone, send: async () => LOST });
  assert.deepEqual(await add(trip(), 2, "kravica"), gone);
});
