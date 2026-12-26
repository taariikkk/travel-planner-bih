import assert from "node:assert/strict";
import test from "node:test";
import { createEurPreference } from "./eur-preference.ts";

function memory() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: (key) => { values.delete(key); } };
}

test("EUR is off until it is chosen, and the choice stays after a reload", () => {
  const storage = memory();
  const preference = createEurPreference(() => storage);
  assert.equal(preference.get(), false);
  preference.set(true);
  assert.equal(preference.get(), true);
  assert.equal(createEurPreference(() => storage).get(), true);
  preference.set(false);
  assert.equal(createEurPreference(() => storage).get(), false);
});

test("tells its subscribers about a change until they leave", () => {
  const preference = createEurPreference(memory);
  let calls = 0;
  const leave = preference.subscribe(() => { calls += 1; });
  preference.set(true);
  assert.equal(calls, 1);
  leave();
  preference.set(false);
  assert.equal(calls, 1);
});

test("works for the open page when the browser gives no storage", () => {
  const preference = createEurPreference(() => { throw new Error("SecurityError"); });
  assert.equal(preference.get(), false);
  preference.set(true);
  assert.equal(preference.get(), true);
});
