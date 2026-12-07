import assert from "node:assert/strict";
import test from "node:test";
import { createMapRecovery, getMapRecovery, mapHttpStatus } from "../destinations/[slug]/map-recovery.ts";

test("satellite failure switches all listeners once and ignores late satellite failures", () => {
  const recovery = createMapRecovery(() => 1000);
  let notifications = 0;
  const stop = recovery.subscribe(() => notifications++);
  recovery.rateLimited("satellite");
  recovery.rateLimited("satellite");
  assert.deepEqual(recovery.getSnapshot(), { mode: "streets", blocked: false, retryAt: 61000 });
  assert.equal(notifications, 1);
  assert.deepEqual(recovery.getServerSnapshot(), { mode: "satellite", blocked: false, retryAt: 0 });
  stop();
  recovery.rateLimited("streets");
  assert.equal(notifications, 1);
});

test("fallback remains until manual retry; early retries cannot send new requests", () => {
  let now = 0;
  const recovery = createMapRecovery(() => now);
  recovery.rateLimited("satellite");
  now = 59999;
  assert.equal(recovery.retry(), false);
  now = 60000;
  assert.equal(recovery.getSnapshot().mode, "streets");
  assert.equal(recovery.retry(), true);
  assert.deepEqual(recovery.getSnapshot(), { mode: "satellite", blocked: false, retryAt: 0 });
});

test("failure of both styles stops requests, then retries only the street map", () => {
  let now = 0;
  const recovery = createMapRecovery(() => now);
  recovery.rateLimited("satellite");
  now = 1000;
  recovery.rateLimited("streets");
  assert.equal(recovery.getSnapshot().blocked, true);
  assert.equal(recovery.retry(), false);
  now = 61000;
  assert.equal(recovery.retry(), true);
  assert.deepEqual(recovery.getSnapshot(), { mode: "streets", blocked: false, retryAt: 0 });
});

test("maps sharing a token reuse recovery without leaking failures to other tokens", () => {
  const a = getMapRecovery("test-a");
  a.rateLimited("satellite");
  assert.equal(getMapRecovery("test-a"), a);
  assert.equal(getMapRecovery("test-a").getSnapshot().mode, "streets");
  assert.equal(getMapRecovery("test-b").getSnapshot().mode, "satellite");
});

test("classifies HTTP statuses without treating renderer errors as rate limits", () => {
  for (const input of [null, undefined, "429", new Error("renderer"), { status: "429" }]) assert.equal(mapHttpStatus(input), undefined);
  for (const status of [401, 403, 404, 429, 500]) assert.equal(mapHttpStatus(Object.assign(new Error("HTTP"), { status })), status);
});
