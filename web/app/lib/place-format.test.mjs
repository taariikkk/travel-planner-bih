import assert from "node:assert/strict";
import test from "node:test";
import { formatDistance, irisCircle, placeDescription } from "../destinations/[slug]/place-format.ts";

test("formatDistance rounds metres to ten and never shows zero", () => {
  assert.equal(formatDistance(0.348, "bs"), "350 m");
  assert.equal(formatDistance(0.004, "bs"), "10 m");
});

test("formatDistance keeps one decimal below ten kilometres in the reader's language", () => {
  assert.equal(formatDistance(1.234, "bs"), "1,2 km");
  assert.equal(formatDistance(1.234, "en"), "1.2 km");
  assert.equal(formatDistance(0.998, "en"), "1 km");
});

test("formatDistance rounds longer distances to whole kilometres", () => {
  assert.equal(formatDistance(42.4, "bs"), "42 km");
});

test("formatDistance is empty without a distance", () => {
  assert.equal(formatDistance(null, "bs"), "");
  assert.equal(formatDistance(undefined, "en"), "");
  assert.equal(formatDistance(Number.NaN, "en"), "");
});

const withMetadata = (metadata) => ({ id: "p", name: "P", category: "cafe", latitude: 43.8, longitude: 18.4, metadata });
const meta = (fields) => ({ descriptionBs: null, descriptionEn: null, description: null, descriptionLanguage: null, address: null, cuisine: null, priceLevel: null, website: null, phone: null, email: null, source: "osm", externalId: null, sourceUrl: null, importedAt: null, lastVerifiedAt: null, ...fields });

test("place description prefers the reader's language and reports the language it is written in", () => {
  assert.deepEqual(placeDescription(withMetadata(meta({ descriptionBs: "Kafana uz rijeku.", descriptionEn: "A cafe by the river." })), "en"), { text: "A cafe by the river.", language: "en" });
  assert.deepEqual(placeDescription(withMetadata(meta({ descriptionBs: "Kafana uz rijeku." })), "en"), { text: "Kafana uz rijeku.", language: "bs" });
  assert.deepEqual(placeDescription(withMetadata(meta({ description: "Stari han.", descriptionLanguage: "bs" })), "en"), { text: "Stari han.", language: "bs" });
  assert.deepEqual(placeDescription(withMetadata(meta({ descriptionEn: "An old inn." })), "bs"), { text: "An old inn.", language: "en" });
});

test("place description is null without text, and blank text counts as missing", () => {
  assert.equal(placeDescription(withMetadata(null), "bs"), null);
  assert.equal(placeDescription({ id: "p", name: "P", category: "cafe", latitude: 1, longitude: 1 }, "bs"), null);
  assert.equal(placeDescription(withMetadata(meta({ descriptionBs: "   ", descriptionEn: "" })), "bs"), null);
  assert.deepEqual(placeDescription(withMetadata(meta({ descriptionBs: "  ", descriptionEn: "Text." })), "bs"), { text: "Text.", language: "en" });
});

test("the explorer iris opens from the click and reaches the farthest corner", () => {
  assert.deepEqual(irisCircle({ x: 100, y: 50 }, 1000, 800), { x: 100, y: 50, radius: Math.ceil(Math.hypot(900, 750)) });
  // Without an origin it opens from the middle; origins outside the viewport are clamped.
  assert.deepEqual(irisCircle(null, 1000, 800), { x: 500, y: 400, radius: Math.ceil(Math.hypot(500, 400)) });
  assert.deepEqual(irisCircle({ x: -40, y: 2000 }, 1000, 800), { x: 0, y: 800, radius: Math.ceil(Math.hypot(1000, 800)) });
  assert.deepEqual(irisCircle({ x: Number.NaN, y: 10 }, 1000, 800), { x: 500, y: 10, radius: Math.ceil(Math.hypot(500, 790)) });
});
