import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const folder = new URL("../components/budget/", import.meta.url);
const css = readFileSync(new URL("budget-form.module.css", folder), "utf8").replace(/\/\*[^]*?\*\//g, "");
const [normal, reduced] = css.split(/@media \(prefers-reduced-motion: reduce\) \{/);
/** The declarations of all rules with exactly this selector. */
function rule(selector) {
  const found = [...normal.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(",").some((one) => one.trim() === selector));
  assert.ok(found.length > 0, `no rule for ${selector}`);
  return found.map(([, , declarations]) => declarations).join(";");
}
const pixels = (selector, property) => Number(rule(selector).match(new RegExp(`(?:^|[;\\s])${property}:\\s*(\\d+)px`))?.[1]);

test("every style of the forms is used, and every used one is there", () => {
  const files = readdirSync(folder).filter((name) => name.endsWith(".tsx")).map((name) => readFileSync(new URL(name, folder), "utf8"));
  const written = new Set([...css.replace(/url\([^)]*\)/g, "").matchAll(/\.([a-z][a-zA-Z]*)/g)].map(([, one]) => one));
  const used = new Set(files.filter((source) => source.includes('from "./budget-form.module.css"')).flatMap((source) => [...source.matchAll(/styles\.([a-zA-Z]+)/g)].map(([, one]) => one)));
  assert.ok(used.size > 8);
  assert.deepEqual([...written].filter((one) => !used.has(one)), [], "not used");
  assert.deepEqual([...used].filter((one) => !written.has(one)), [], "not written");
});

test("what is pressed or written in is large enough for a finger", () => {
  for (const selector of [".field", ".category", ".round", ".quiet"]) assert.ok(Math.max(pixels(selector, "min-height") || 0, pixels(selector, "height") || 0) >= 44, selector);
  assert.ok(pixels(".round", "width") >= 44);
});

test("a phone does not zoom into a field, and a long amount stays on its line", () => {
  assert.match(rule(".field"), /font: 400 16px/);
  assert.match(rule(".money"), /white-space: nowrap/);
});

test("the line under the amount is its focus, in whichever order the build puts the styles", () => {
  // The outline of globals.css is as strong as `.money input`, so it would win wherever it comes later.
  assert.match(rule(".money input:focus-visible"), /outline:\s*none/);
  assert.match(rule(".money:has(input:focus-visible)"), /box-shadow/);
});

test("a category is told by its name and by a mark, never by its colour alone", () => {
  assert.match(rule(".category"), /var\(--fill\)/);
  assert.match(rule(".category:has(input:checked)"), /color: var\(--ink\)/);
  assert.match(rule(".category:has(input:focus-visible)"), /outline: 2px solid/);
});

test("the form stands still for people who asked for less motion", () => {
  const still = reduced.slice(0, reduced.indexOf("{ animation: none; transition: none; }")).split(",").map((selector) => selector.trim());
  const moving = [...normal.matchAll(/([^{}]+)\{[^{}]*(?:transition|animation): (?!none)[^{}]*\}/g)].flatMap(([, selectors]) => selectors.split(",")).map((selector) => selector.trim());
  assert.ok(moving.length > 3);
  for (const selector of moving) assert.ok(still.includes(selector), `${selector} keeps moving`);
});
