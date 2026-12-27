import assert from "node:assert/strict";
import test from "node:test";
import { sceneProgress, sceneTopAt } from "./held-scene.ts";

/** Twice as tall as the screen that it holds, and it starts while its last third is still coming in. */
const scene = { view: 800, height: 1560, held: 800, early: 0.3 };

test("a held scene starts while it comes in and is over when it has nothing more to show", () => {
  assert.equal(sceneProgress({ ...scene, top: 900 }), 0);
  assert.equal(sceneProgress({ ...scene, top: 240 }), 0);
  assert.equal(sceneProgress({ ...scene, top: -760 }), 1);
  assert.equal(sceneProgress({ ...scene, top: -5000 }), 1);
  assert.ok(Math.abs(sceneProgress({ ...scene, top: -260 }) - 0.5) < 1e-9);
});

test("a scene no taller than what it holds does not divide by zero", () => {
  assert.equal(sceneProgress({ ...scene, height: 800, top: -10 }), 1);
  assert.equal(sceneProgress({ ...scene, height: 800, top: 900 }), 0);
});

test("the place for a moment of the scene is the way back from its progress", () => {
  for (const progress of [0, 0.25, 0.5, 1]) {
    const top = sceneTopAt({ ...scene, progress });
    assert.ok(Math.abs(sceneProgress({ ...scene, top }) - progress) < 1e-9);
  }
});
