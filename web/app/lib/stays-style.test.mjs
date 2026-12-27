import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../destinations/[slug]/stays.module.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const [normal, reduced] = css.split(/@media \(prefers-reduced-motion: reduce\) \{/);
/** What a wide board adds to the narrow one, which is also the phone and the panel of the map. */
const wide = normal.slice(normal.indexOf("@container stays (min-width: 640px)"));
const narrow = normal.slice(0, normal.indexOf("@container stays (min-width: 640px)"));

/** The declarations of all rules with exactly this selector. */
function rule(selector, source = narrow) {
  const found = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(",").some((one) => one.trim() === selector));
  assert.ok(found.length > 0, `no rule for ${selector}`);
  return found.map(([, , declarations]) => declarations).join(";");
}

test("the scale and the bars share their columns, so a bar stands under its price", () => {
  assert.match(rule(".board"), /container:\s*stays \/ inline-size/);
  for (const selector of [".axis", ".row"]) assert.match(rule(selector, wide), /grid-template-columns:\s*var\(--columns\)/, selector);
  for (const selector of [".scale", ".track"]) assert.match(rule(selector, wide), /grid-column:\s*2;/, selector);
  // Narrow, both take the whole width.
  for (const selector of [".scale", ".track"]) assert.match(rule(selector), /grid-column:\s*1 \/ -1/, selector);
  assert.equal(rule(".axis").match(/padding-inline:[^;]*/)?.[0], rule(".row").match(/padding-inline:[^;]*/)?.[0]);
});

test("the middle of the handle stands exactly on its price", () => {
  // A native range keeps its thumb inside, so half a thumb hangs over each end.
  const handle = rule(".handle");
  assert.match(handle, /width:\s*calc\(100% \+ var\(--thumb\)\)/);
  assert.match(handle, /margin:\s*0 calc\(var\(--thumb\) \/ -2\)/);
  for (const thumb of ["::-webkit-slider-thumb", "::-moz-range-thumb"]) assert.match(rule(`.handle${thumb}`), /width:\s*var\(--thumb\)/);
});

test("what is pressed is large enough for a finger", () => {
  for (const selector of [".chip", ".sortOption", ".toggle", ".row"]) assert.ok(Number(rule(selector).match(/min-height:\s*(\d+)px/)?.[1]) >= 44, selector);
  assert.ok(Number(rule(".handle").match(/height:\s*(\d+)px/)?.[1]) >= 44);
});

test("the dialog that adds a stay to a budget keeps to a phone's width and a finger's size", () => {
  const dialog = ["../destinations/[slug]/add-to-plan.module.css", "../components/trips/trip-chooser.module.css"]
    .map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n").replace(/\/\*[^]*?\*\//g, "");
  for (const selector of [".otherTrip", ".suggested", ".planToggle"]) assert.ok(Number(rule(selector, dialog).match(/min-height:\s*(\d+)px/)?.[1]) >= 44, selector);
  // The two counters stand beside each other only where both fit; the calculation breaks between its two halves.
  assert.match(rule(".counts", dialog), /repeat\(auto-fit, minmax\(min\(100%, \d+px\), 1fr\)\)/);
  assert.match(rule(".cost", dialog), /flex-wrap:\s*wrap/);
});

test("a long name breaks, a price never does", () => {
  assert.match(rule(".name"), /overflow-wrap:\s*anywhere/);
  for (const selector of [".price", ".eur"]) assert.match(rule(selector), /white-space:\s*nowrap/, selector);
});

test("a row reached by keyboard is not under the scale that sticks to the top", () => {
  assert.match(rule(".axis"), /position:\s*sticky/);
  assert.match(rule(".row"), /scroll-margin-top:/);
});

test("everything that moves stops for people who asked for less motion", () => {
  const moving = [...normal.matchAll(/([^{};]+)\{[^{}]*(?:transition|animation):[^{}]*\}/g)].flatMap(([, selectors]) => selectors.split(",")).map((selector) => selector.trim());
  assert.ok(moving.length > 0);
  for (const selector of moving) assert.match(rule(selector, reduced), /(?:transition|animation):\s*none/, `${selector} keeps moving`);
});
