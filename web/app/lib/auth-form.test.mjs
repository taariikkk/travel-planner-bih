import assert from "node:assert/strict";
import test from "node:test";
import { AUTH_LIMITS, authProblem, charactersLeft, looksLikeEmail, validateAuth } from "./auth-form.ts";
import { text } from "./i18n.ts";

const values = (changes = {}) => ({ displayName: "Amra", email: "amra@example.ba", password: "tajna-rijeka", ...changes });

test("a complete form has no problems", () => {
  assert.deepEqual(validateAuth("register", values()), {});
  assert.deepEqual(validateAuth("login", values({ displayName: "" })), {});
});

test("every empty field is named, and login never asks for a display name", () => {
  const empty = { displayName: "  ", email: " ", password: "" };
  assert.deepEqual(validateAuth("register", empty), { displayName: "required", email: "required", password: "required" });
  assert.deepEqual(validateAuth("login", empty), { email: "required", password: "required" });
});

test("an email needs one @ with something on both sides, as on the server", () => {
  for (const email of ["amra", "@example.ba", "amra@", "amra@@example.ba", "am ra@example.ba"]) assert.equal(validateAuth("login", values({ email })).email, "invalid", email);
  assert.deepEqual(validateAuth("login", values({ email: "amra@localhost" })), {});
});

test("password length counts only when choosing one", () => {
  assert.equal(validateAuth("register", values({ password: "1234567" })).password, "short");
  assert.deepEqual(validateAuth("register", values({ password: "12345678" })), {});
  assert.equal(validateAuth("register", values({ password: "x".repeat(AUTH_LIMITS.passwordMax + 1) })).password, "long");
  assert.deepEqual(validateAuth("login", values({ password: "123" })), {});
});

test("the tick waits for a whole address", () => {
  assert.equal(looksLikeEmail("amra@example"), false);
  assert.equal(looksLikeEmail("amra@example."), false);
  assert.equal(looksLikeEmail(" amra@example.ba "), true);
});

test("the password says how many characters are missing", () => {
  assert.deepEqual(["", "1234567", "12345678", "1234567890"].map(charactersLeft), [8, 1, 0, 0]);
  assert.deepEqual([8, 3, 1].map(text.bs.auth.passwordLeft), ["Još 8 znakova", "Još 3 znaka", "Još 1 znak"]);
  assert.deepEqual([3, 1].map(text.en.auth.passwordLeft), ["3 more characters", "1 more character"]);
});

test("server answers become problems the screen can explain in its own language", () => {
  assert.equal(authProblem("login", 401), "credentials");
  assert.equal(authProblem("register", 409), "email-taken");
  assert.equal(authProblem("register", 400), "invalid");
  assert.equal(authProblem("login", 429), "too-many");
  assert.equal(authProblem("login", 500), "unknown");
  for (const language of ["bs", "en"]) {
    for (const problem of ["credentials", "email-taken", "invalid", "too-many", "network", "unknown"]) assert.ok(text[language].auth.problems[problem], `${language} ${problem}`);
  }
});
