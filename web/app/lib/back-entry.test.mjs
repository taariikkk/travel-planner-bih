import assert from "node:assert/strict";
import test from "node:test";
import { createBackEntry } from "./back-entry.ts";

/** A browser history that leaves only when `leave` is called, as a real one answers `back()` later. */
function browser() {
  const page = {
    entries: [{ __NA: true, tree: "trip" }],
    listeners: new Set(),
    backs: 0,
    history: {
      get state() { return page.entries.at(-1); },
      pushState(state, _title, url) {
        assert.equal(url, undefined, "the address stays as it is");
        page.entries.push(state);
      },
      back() { page.backs += 1; },
    },
    events: {
      addEventListener(type, listener) { assert.equal(type, "popstate"); page.listeners.add(listener); },
      removeEventListener(type, listener) { assert.equal(type, "popstate"); page.listeners.delete(listener); },
    },
    leave() {
      page.entries.pop();
      for (const listener of [...page.listeners]) listener();
    },
  };
  return page;
}

function opened(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = browser();
  let closed = 0;
  const entry = createBackEntry(page.history, page.events, () => { closed += 1; });
  entry.open();
  return { page, entry, closed: () => closed };
}

test("opening adds one entry that Next still takes for its own", (t) => {
  const { page, entry } = opened(t);
  entry.open();

  assert.deepEqual(page.entries, [{ __NA: true, tree: "trip" }, { __NA: true, tree: "trip" }]);
});

test("going back closes, without going back once more", (t) => {
  const { page, closed } = opened(t);
  page.leave();
  t.mock.timers.tick(1000);

  assert.deepEqual([closed(), page.backs, page.listeners.size], [1, 0, 0]);
});

test("closing by a button takes the entry away, also when it is pressed twice", (t) => {
  const { page, entry, closed } = opened(t);
  entry.close();
  entry.close();
  assert.deepEqual([page.backs, closed()], [1, 0]);

  page.leave();
  assert.deepEqual([closed(), page.listeners.size], [1, 0]);

  // Nothing is left to happen later.
  t.mock.timers.tick(1000);
  entry.close();
  assert.deepEqual([closed(), page.backs], [1, 1]);
});

test("a browser that does not go back cannot keep it open", (t) => {
  const { page, entry, closed } = opened(t);
  entry.close();
  t.mock.timers.tick(399);
  assert.equal(closed(), 0);
  t.mock.timers.tick(1);

  assert.deepEqual([closed(), page.listeners.size], [1, 0]);
});

test("it can be opened again after it was closed", (t) => {
  const { page, entry, closed } = opened(t);
  page.leave();
  entry.open();
  assert.equal(page.entries.length, 2);
  page.leave();

  assert.equal(closed(), 2);
});

test("leaving the page while it is open leaves nothing behind", (t) => {
  const { page, entry, closed } = opened(t);
  entry.close();
  entry.dispose();
  t.mock.timers.tick(1000);

  assert.deepEqual([page.listeners.size, closed()], [0, 0]);
});
