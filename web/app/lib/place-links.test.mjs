import assert from "node:assert/strict";
import test from "node:test";
import { directionsUrl, priceDots, safeExternalUrl, telHref, websiteLabel } from "../destinations/[slug]/place-links.ts";

test("only http(s) websites become links", () => {
  for (const unsafe of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "vbscript:msgbox(1)", "ftp://example.ba/file", "mailto:info@example.ba", "   ", "", null, undefined, "localhost", "https://exa mple.ba"]) {
    assert.equal(safeExternalUrl(unsafe), null, String(unsafe));
  }
});

test("bare hosts get https, http(s) URLs are kept, and only the first of several values is used", () => {
  assert.equal(safeExternalUrl("www.example.ba"), "https://www.example.ba/");
  assert.equal(safeExternalUrl("example.ba/menu"), "https://example.ba/menu");
  assert.equal(safeExternalUrl("http://example.ba/menu"), "http://example.ba/menu");
  assert.equal(safeExternalUrl("  https://example.ba  "), "https://example.ba/");
  assert.equal(safeExternalUrl("https://a.example.ba; https://b.example.ba"), "https://a.example.ba/");
});

test("website label is the host without www", () => {
  assert.equal(websiteLabel("https://www.example.ba/menu"), "example.ba");
  assert.equal(websiteLabel("http://restoran.example.ba/"), "restoran.example.ba");
});

test("phone links use the first number, keep only + and digits, and need at least 6 digits", () => {
  assert.equal(telHref("+387 33 123-456; +387 61 000 000"), "tel:+38733123456");
  assert.equal(telHref("033/123-456"), "tel:033123456");
  assert.equal(telHref("Recepcija: +387 (33) 123 456"), "tel:+38733123456");
  for (const unsafe of ["abc", "12345", "", "   ", null, undefined, "javascript:alert(1)"]) assert.equal(telHref(unsafe), null, String(unsafe));
});

test("directions open Google Maps with six decimals and no trailing zeros", () => {
  assert.equal(directionsUrl(43.337312345, 17.815), "https://www.google.com/maps/dir/?api=1&destination=43.337312,17.815");
  assert.equal(directionsUrl(44, 18.5), "https://www.google.com/maps/dir/?api=1&destination=44,18.5");
});

test("price level becomes up to three dots", () => {
  assert.deepEqual(["budget", "standard", "premium", "x", null, undefined, "PREMIUM"].map(priceDots), [1, 2, 3, 0, 0, 0, 3]);
});
