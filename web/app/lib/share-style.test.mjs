import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "").replaceAll("\r\n", "\n");
const SHEETS = ["components/trips/share-dialog.module.css", "components/trips/trip-stage.module.css", "share/[token]/shared-trip.module.css"];

test("the page behind a link stays out of search engines and never gives its address away", () => {
  const page = read("share/[token]/page.tsx");
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /referrer: "no-referrer"/);
});

test("the trip is asked for by the browser, so the limit counts visitors and not the Next server", () => {
  assert.doesNotMatch(read("share/[token]/page.tsx"), /apiFetch|openSharedTrip|fetch\(/);
  assert.match(read("share/[token]/shared-trip.tsx"), /^"use client";/);
});

test("nothing about money, notes or the owner is drawn for the recipient", () => {
  assert.doesNotMatch(read("share/[token]/shared-trip.tsx"), /money|budget|notes|traveller=|displayName/i);
});

test("every selector has a class of its own, or the production build stops", () => {
  for (const file of SHEETS) {
    for (const [, selectors] of read(file).matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)) {
      for (const selector of selectors.split(/,(?![^(]*\))/)) assert.match(selector, /\.[a-z]/i, `${file}: ${selector.trim()}`);
    }
  }
});

test("links and quiet buttons are large enough for a finger", () => {
  assert.match(read("share/[token]/shared-trip.module.css"), /\.directions \{[^}]*min-height: 44px/);
  assert.match(read("components/trips/share-dialog.module.css"), /\.link \{[^}]*min-height: 44px/);
});

test("the page does not scroll sideways, and what moves stops for people who asked for less motion", () => {
  assert.match(read("share/[token]/shared-trip.module.css"), /\.page \{[^}]*overflow-x: clip/);
  for (const file of SHEETS) {
    const [normal, reduced = ""] = read(file).split("@media (prefers-reduced-motion: reduce) {");
    for (const [, selector] of normal.matchAll(/([^{};]+)\{[^{}]*transition:[^{}]*\}/g)) assert.ok(reduced.includes(selector.trim()), `${file}: ${selector.trim()}`);
  }
});
