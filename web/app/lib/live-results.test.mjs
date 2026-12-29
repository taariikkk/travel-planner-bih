import assert from "node:assert/strict";
import test from "node:test";
import { createLiveResults } from "./live-results.ts";

const DELAY = 120;

/** Stands in for the API: a request waits until it is answered with places, or with what went wrong. */
function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const requests = [];
  const live = createLiveResults({
    ask: (question, signal) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      requests.push({ question, signal, resolve });
    }),
    keyOf: (question) => question,
    delayMs: DELAY,
  });
  return {
    live,
    requests,
    asked: () => requests.map(({ question }) => question),
    now: () => live.getSnapshot(),
    pause: () => t.mock.timers.tick(DELAY),
    async answer(answer, request = requests.at(-1)) {
      request.resolve(Array.isArray(answer) ? { ok: true, data: answer } : { ok: false, expired: answer === "expired" });
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

test("shows nothing until something is picked", (t) => {
  const { live, now, asked, pause } = setup(t);
  assert.deepEqual(now(), { status: "idle", results: [], stale: false, expired: false });
  live.show(null);
  pause();
  assert.deepEqual(asked(), []);
});

test("asks at once for the first choice", async (t) => {
  const { live, now, asked, answer } = setup(t);
  live.show("rijeka");
  assert.deepEqual(asked(), ["rijeka"]);
  assert.equal(now().status, "searching");

  await answer(["Jajce"]);
  assert.deepEqual(now(), { status: "done", results: ["Jajce"], stale: false, expired: false });
});

test("keeps the old places while the next ones are on their way, and asks once for a quick run of changes", async (t) => {
  const { live, now, asked, answer, pause } = setup(t);
  live.show("3 dana");
  await answer(["Jajce"]);

  live.show("4 dana");
  live.show("5 dana");
  assert.deepEqual(asked(), ["3 dana"]);
  assert.deepEqual(now(), { status: "done", results: ["Jajce"], stale: true, expired: false });

  pause();
  assert.deepEqual(asked(), ["3 dana", "5 dana"]);
  await answer(["Neum"]);
  assert.deepEqual(now(), { status: "done", results: ["Neum"], stale: false, expired: false });
});

test("drops the answer to an earlier choice, however late it comes", async (t) => {
  const { live, now, requests, answer, pause } = setup(t);
  live.show("rijeka");
  live.show("vino");
  assert.equal(requests[0].signal.aborted, true);
  pause();
  await answer(["Trebinje"], requests[1]);
  await answer(["Jajce"], requests[0]);
  assert.deepEqual(now().results, ["Trebinje"]);
});

test("coming back to the choice on the screen needs no request", async (t) => {
  const { live, now, asked, answer, pause } = setup(t);
  live.show("rijeka");
  await answer(["Jajce"]);
  live.show("vino");
  live.show("rijeka");
  assert.equal(now().stale, false);
  pause();
  assert.deepEqual(asked(), ["rijeka"]);

  live.show("rijeka");
  assert.deepEqual(asked(), ["rijeka"]);
});

test("a failure takes the old places away and can be tried again", async (t) => {
  const { live, now, asked, answer, pause } = setup(t);
  live.show("rijeka");
  await answer(["Jajce"]);
  live.show("vino");
  pause();
  await answer("failed");
  assert.deepEqual(now(), { status: "error", results: [], stale: false, expired: false });

  live.retry();
  assert.equal(now().status, "searching");
  assert.deepEqual(asked(), ["rijeka", "vino", "vino"]);
  await answer(["Trebinje"]);
  assert.deepEqual(now().results, ["Trebinje"]);
});

test("another choice after a failure is asked for at once", async (t) => {
  const { live, now, asked, answer } = setup(t);
  live.show("rijeka");
  await answer("failed");
  live.show("vino");
  assert.deepEqual(asked(), ["rijeka", "vino"]);
  assert.equal(now().status, "searching");
});

test("says when the session is over", async (t) => {
  const { live, now, answer } = setup(t);
  live.show("rijeka");
  await answer("expired");
  assert.equal(now().expired, true);
});

test("clearing the choice clears the places and stops the request", async (t) => {
  const { live, now, requests, answer } = setup(t);
  live.show("rijeka");
  live.show(null);
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(now().status, "idle");
  await answer(["Jajce"]);
  assert.deepEqual(now().results, []);
});

test("can be left and entered again, as React does while developing", async (t) => {
  const { live, now, asked, answer } = setup(t);
  live.show("rijeka");
  live.dispose();
  live.show("rijeka");
  assert.deepEqual(asked(), ["rijeka", "rijeka"]);
  await answer(["Jajce"]);
  assert.deepEqual(now().results, ["Jajce"]);
});

test("tells its listeners about every change, until they leave", async (t) => {
  const { live, answer } = setup(t);
  let calls = 0;
  const leave = live.subscribe(() => { calls += 1; });
  live.show("rijeka");
  await answer(["Jajce"]);
  assert.equal(calls, 2);
  leave();
  live.show(null);
  assert.equal(calls, 2);
});
