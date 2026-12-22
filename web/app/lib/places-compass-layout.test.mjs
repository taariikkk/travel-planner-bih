import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../destinations/[slug]/places-compass.module.css", import.meta.url), "utf8");
const desktop = css.slice(css.indexOf("@media (min-width: 1024px)"));

// A base `grid-area` written after the desktop media query wins the cascade and
// throws the map, the heading and the list into one implicit column.
test("the places section places its parts by line, never by a grid-area that can override the desktop grid", () => {
  assert.doesNotMatch(css, /grid-area\s*:/);
  assert.doesNotMatch(css, /grid-template-areas\s*:/);
});

test("on desktop the map takes the left columns and the heading and the list stay beside it", () => {
  for (const [part, column] of [["map", "1 / span 7"], ["head", "9 / span 4"], ["side", "9 / span 4"]]) {
    assert.match(desktop, new RegExp(`\\.${part}[^{]*\\{[^}]*grid-column:\\s*${column.replace(/[/]/g, "\\/")}`), part);
  }
});

test("the compass is a dial on the map, not a separate grid item", () => {
  assert.doesNotMatch(desktop, /\.compass[^{]*\{[^}]*grid-column/);
  assert.match(css, /\.dial\s*\{[^}]*position:\s*absolute/);
});
