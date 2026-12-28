import assert from "node:assert/strict";
import test from "node:test";
import { getAccountItems, getNavigationItems, hasSiteHeader, isActivePath, isNightRoute, isProtectedPath } from "./navigation.ts";

test("returns public navigation for a signed-out visitor", () => {
  assert.deepEqual(getNavigationItems(false), [
    { key: "how", href: "/#kako-funkcionise" },
    { key: "publicExplore", href: "/explore" },
    { key: "login", href: "/login" },
    { key: "register", href: "/register" },
  ]);
});

test("returns application navigation for a signed-in user", () => {
  assert.deepEqual(getNavigationItems(true), [
    { key: "dashboard", href: "/dashboard" },
    { key: "explore", href: "/explore" },
    { key: "recommendations", href: "/recommendations" },
    { key: "trips", href: "/trips" },
    { key: "budget", href: "/budget" },
  ]);
});

test("keeps settings out of the bar and in the account menu", () => {
  assert.equal(getNavigationItems(true).some((item) => item.key === "settings"), false);
  assert.deepEqual(getAccountItems(), [{ key: "settings", href: "/settings" }]);
});

test("marks redesigned routes as night routes", () => {
  assert.equal(isNightRoute("/"), true);
  assert.equal(isNightRoute("/explore"), true);
  assert.equal(isNightRoute("/recommendations"), true);
  assert.equal(isNightRoute("/login"), true);
  assert.equal(isNightRoute("/register"), true);
  assert.equal(isNightRoute("/settings"), true);
  assert.equal(isNightRoute("/budget"), true);
  assert.equal(isNightRoute("/dashboard"), true);
  for (const path of ["/explorer", "/login/extra", "/settings/extra", "/dashboard/extra", "/budget/extra"]) assert.equal(isNightRoute(path), false, path);
});

test("marks single destination pages as night routes", () => {
  assert.equal(isNightRoute("/destinations/mostar"), true);
  assert.equal(isNightRoute("/destinations/banja-luka"), true);
  for (const path of ["/destinationsx", "/destinations/", "/destinations", "/destinations/mostar/extra"]) assert.equal(isNightRoute(path), false, path);
});

test("marks the trips list and single trip pages as night routes", () => {
  assert.equal(isNightRoute("/trips"), true);
  assert.equal(isNightRoute("/trips/abc"), true);
  for (const path of ["/trips/abc/extra", "/trips/", "/tripsx"]) assert.equal(isNightRoute(path), false, path);
});

test("the budget of one trip is a night route and belongs to the budgets, not to the trips", () => {
  assert.equal(isNightRoute("/trips/abc/budget"), true);
  assert.equal(isNightRoute("/trips/abc/budget/extra"), false);
  assert.equal(isActivePath("/trips/abc/budget", "/budget"), true);
  assert.equal(isActivePath("/trips/abc/budget", "/trips"), false);
  assert.equal(isActivePath("/budget", "/budget"), true);
  assert.equal(isActivePath("/trips/abc", "/budget"), false);
});

test("the page behind a shared link is a night route that anybody may open", () => {
  assert.equal(isNightRoute("/share/V3nQx8rT0kLm2ZbYh5sWcA"), true);
  for (const path of ["/share", "/share/", "/share/abc/extra", "/shared/abc"]) assert.equal(isNightRoute(path), false, path);
  assert.equal(isProtectedPath("/share/V3nQx8rT0kLm2ZbYh5sWcA"), false);
  assert.equal(hasSiteHeader("/share/V3nQx8rT0kLm2ZbYh5sWcA"), true);
});

test("treats destination pages as part of explore and matches nested routes", () => {
  assert.equal(isActivePath("/destinations/mostar", "/explore"), true);
  assert.equal(isActivePath("/explorer", "/explore"), false);
  assert.equal(isActivePath("/trips/42", "/trips"), true);
  assert.equal(isActivePath("/login", "/"), false);
});

test("login and register stand without the site header, every other page keeps it", () => {
  for (const path of ["/login", "/register"]) assert.equal(hasSiteHeader(path), false, path);
  for (const path of ["/", "/explore", "/settings", "/trips/abc", "/login/extra"]) assert.equal(hasSiteHeader(path), true, path);
});
