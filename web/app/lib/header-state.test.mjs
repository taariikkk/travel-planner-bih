import assert from "node:assert/strict";
import test from "node:test";
import { nextHeaderState } from "./header-state.ts";

const viewport = 1000;
const step = (state, lastY, y) => nextHeaderState({ state, lastY }, y, viewport);

test("rests at the top within the first few pixels", () => {
  assert.deepEqual(step("scrolled", 300, 10), { state: "top", lastY: 10 });
});

test("becomes a floating island once the page leaves the top", () => {
  assert.deepEqual(step("top", 0, 120), { state: "scrolled", lastY: 120 });
});

test("slips away when reading down past most of the first screen", () => {
  assert.deepEqual(step("scrolled", 640, 700), { state: "hidden", lastY: 700 });
});

test("stays visible while reading down near the top of the page", () => {
  assert.deepEqual(step("scrolled", 300, 400), { state: "scrolled", lastY: 400 });
});

test("comes back as soon as the reader scrolls up", () => {
  assert.deepEqual(step("hidden", 1500, 1480), { state: "scrolled", lastY: 1480 });
});

test("ignores small jitters so the island never flickers", () => {
  assert.deepEqual(step("hidden", 1500, 1497), { state: "hidden", lastY: 1500 });
  assert.deepEqual(step("scrolled", 1500, 1504), { state: "scrolled", lastY: 1500 });
});
