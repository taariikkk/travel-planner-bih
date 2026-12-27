import assert from "node:assert/strict";
import test from "node:test";
import { getAuthModeHref, getSafeReturnTo } from "./auth-return-to.ts";

test("accepts only internal return paths", () => {
  assert.equal(getSafeReturnTo("/destinations/mostar"), "/destinations/mostar");
  assert.equal(getSafeReturnTo("/destinations/mostar?source=favorite"), "/destinations/mostar?source=favorite");
  assert.equal(getSafeReturnTo("https://example.test"), "/dashboard");
  assert.equal(getSafeReturnTo("//example.test"), "/dashboard");
  assert.equal(getSafeReturnTo("/\\example.test"), "/dashboard");
  assert.equal(getSafeReturnTo(null), "/dashboard");
});

test("keeps a safe return path while switching auth modes", () => {
  assert.equal(getAuthModeHref("/register", "/destinations/mostar"), "/register?returnTo=%2Fdestinations%2Fmostar");
  assert.equal(getAuthModeHref("/login", "/dashboard"), "/login");
});

test("sends a guest back to the protected page after login", () => {
  assert.equal(getAuthModeHref("/login", "/trips/abc"), "/login?returnTo=%2Ftrips%2Fabc");
  assert.equal(getSafeReturnTo("/trips/abc"), "/trips/abc");
  assert.equal(getAuthModeHref("/login", "/recommendations"), "/login?returnTo=%2Frecommendations");
  assert.equal(getSafeReturnTo("/recommendations"), "/recommendations");
});
