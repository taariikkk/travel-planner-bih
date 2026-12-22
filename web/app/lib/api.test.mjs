import assert from "node:assert/strict";
import test from "node:test";
import { apiFetch } from "./api.ts";

test("apiFetch hands back fetch's own promise, so an abort before the next microtask already has the caller's handler", () => {
  const original = globalThis.fetch;
  const pending = new Promise(() => {});
  let request;
  globalThis.fetch = (url, init) => { request = { url, init }; return pending; };
  try {
    const result = apiFetch("/api/destinations/sarajevo/map-places", { cache: "no-store" }, "token");
    assert.equal(result, pending);
    assert.match(request.url, /\/api\/destinations\/sarajevo\/map-places$/);
    assert.equal(request.init.cache, "no-store");
    assert.equal(request.init.headers.Authorization, "Bearer token");
  } finally {
    globalThis.fetch = original;
  }
});
