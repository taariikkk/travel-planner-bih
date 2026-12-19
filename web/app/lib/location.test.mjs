import assert from "node:assert/strict";
import test from "node:test";
import { formatLocation, formatStayRange } from "./i18n.ts";

test("formatLocation puts the country before the entity", () => {
  assert.equal(formatLocation("Federacija BiH", "bs"), "Bosna i Hercegovina, Federacija BiH");
  assert.equal(formatLocation("Republika Srpska", "bs"), "Bosna i Hercegovina, Republika Srpska");
  assert.equal(formatLocation("federacija bih", "en"), "Bosnia and Herzegovina, Federation of BiH");
  assert.equal(formatLocation("Brčko distrikt", "en"), "Bosnia and Herzegovina, Brčko District");
});

test("formatLocation never repeats or drops the country", () => {
  for (const empty of [null, undefined, "", "   "]) assert.equal(formatLocation(empty, "bs"), "Bosna i Hercegovina");
  assert.equal(formatLocation("Bosna i Hercegovina", "bs"), "Bosna i Hercegovina");
  assert.equal(formatLocation("BiH", "en"), "Bosnia and Herzegovina");
  assert.equal(formatLocation("Bosnia and Herzegovina", "bs"), "Bosna i Hercegovina");
  assert.equal(formatLocation("Hercegovina", "bs"), "Bosna i Hercegovina, Hercegovina");
});

test("formatStayRange uses Bosnian plurals and an en dash", () => {
  assert.equal(formatStayRange(1, 1, "bs"), "1 dan");
  assert.equal(formatStayRange(1, 2, "bs"), "1–2 dana");
  assert.equal(formatStayRange(2, 4, "en"), "2–4 days");
  assert.equal(formatStayRange(1, 1, "en"), "1 day");
});
