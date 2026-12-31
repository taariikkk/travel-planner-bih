import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { amountInset, CATEGORY_COLORS, EMPTY_BAND, GHOST_OPACITY } from "./budget-bands.ts";
import { NAME_SIZE, NARROW_ROW } from "./budget-rows.ts";
import { photoEdge, rowsEdge, WIDE_QUERY } from "./budget-scene.ts";

const app = new URL("../", import.meta.url);
const folder = new URL("(budget)/", app);
const whole = readFileSync(new URL("budget.module.css", folder), "utf8").replace(/\/\*[^]*?\*\//g, "");
const read = (file) => readFileSync(new URL(file, app), "utf8").replace(/\/\*[^]*?\*\//g, "").split(/@media \(prefers-reduced-motion: reduce\) \{/);
const [normal, reduced] = read("(budget)/budget.module.css");
const [trip] = read("trips/[id]/trip.module.css");
/** Everything inside `@media WIDE_QUERY`, whose closing brace stands at the start of a line. */
const wide = [...normal.matchAll(/@media \(min-width: 900px\) \{([^]*?)\n\}/g)].map(([, rules]) => rules).join("\n");
const everywhere = normal.replace(/@(?:media|container)[^{]*\{[^]*?\n\}/g, "");

/** The declarations of all rules with exactly this selector. */
function rule(selector, css = everywhere) {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(",").some((one) => one.trim() === selector));
  assert.ok(found.length > 0, `no rule for ${selector}`);
  return found.map(([, , declarations]) => declarations).join(";");
}
const pixels = (selector, property, css) => Number(rule(selector, css).match(new RegExp(`(?:^|[;\\s])${property}:\\s*(\\d+)px`))?.[1]);

test("the page and its drawing agree on where a computer begins", () => {
  const queries = [...whole.matchAll(/@media ([^{]*width[^{]*)\{/g)].map(([, query]) => query.trim());
  assert.ok(queries.includes(WIDE_QUERY));
  // The rest is for low screens of the same computers.
  for (const query of queries) assert.ok(query === WIDE_QUERY || /^\(min-width: (?:900|1200)px\) and \(max-height: \d+px\)$/.test(query), query);
});

test("the text begins where the drawing ends the photo, on both pages", () => {
  assert.match(rule('.scene[data-view="all"]', wide), /--edge: var\(--rows-edge\)/);
  for (const [name, edge] of [["--edge", photoEdge], ["--rows-edge", rowsEdge]]) {
    const [, least, share, less, most] = rule(".scene", wide).match(new RegExp(`${name}: clamp\\((\\d+)px, ([\\d.]+)cqi - (\\d+)px, ([\\d.]+)cqi\\)`)).map(Number);
    for (const width of [885, 900, 1024, 1200, 1440, 1920]) assert.equal(Math.round(Math.max(least, Math.min((share / 100) * width - less, (most / 100) * width))), Math.round(edge(width)), `${name} ${width}`);
  }
});

test("the name on a row is as large as its rules count, from the width where they do", () => {
  const [, from, rules] = whole.match(/@container \(min-width: (\d+)px\) \{([^]*?)\n\}/);
  assert.ok(rowsEdge(Number(from)) >= NARROW_ROW && rowsEdge(Number(from) - 1) < NARROW_ROW);
  const size = (css) => Number(rule(".rowName", css).match(/font(?:-size)?:[^;]*?(\d+)px/)[1]);
  assert.deepEqual({ wide: size(rules), narrow: size(everywhere) }, NAME_SIZE);
});

test("the amounts of the bands end where the drawing measures them", () => {
  assert.equal(Number(rule(".bands").match(/--inset: (\d+)px/)[1]), amountInset(false));
  assert.equal(Number(rule(".bands", wide).match(/--inset: (\d+)px/)[1]), amountInset(true));
  assert.match(rule(".text"), /padding-right: var\(--inset\)/);
});

test("the bands have the colours of their rules", () => {
  assert.match(rule(".track"), new RegExp(`fill: ${EMPTY_BAND}`));
  assert.match(rule(".budgetBand", trip), new RegExp(`background: ${EMPTY_BAND}`));
  assert.match(rule(".ghost"), new RegExp(`opacity: ${String(GHOST_OPACITY).replace(/^0/, "")}`));
  // Every colour comes from CATEGORY_COLORS through `categoryStyle`.
  for (const { fill } of Object.values(CATEGORY_COLORS)) assert.ok(!whole.includes(fill), fill);
});

test("everything that moves stops for people who asked for less motion", () => {
  // The commas inside `:is()` do not divide selectors.
  const selectorsOf = (list) => list.split(/,(?![^(]*\))/).map((selector) => selector.trim());
  const moving = [...normal.matchAll(/([^{};]+)\{[^{}]*(?:transition|animation): (?!none)[^{}]*\}/g)].flatMap(([, selectors]) => selectorsOf(selectors));
  assert.ok(moving.length > 0);
  const stopped = selectorsOf(reduced.slice(0, reduced.indexOf("{")));
  assert.match(reduced, /\{ animation: none; transition: none; \}/);
  for (const selector of moving) assert.ok(stopped.includes(selector), `${selector} keeps moving`);
});

test("a long name breaks, an amount never does", () => {
  for (const selector of [".tripName", ".what"]) assert.match(rule(selector), /overflow-wrap:\s*anywhere/, selector);
  for (const selector of [".money", ".rolling"]) assert.match(rule(selector), /white-space:\s*nowrap/, selector);
  // On a photo there is one line for it, so there it ends with dots instead.
  for (const selector of [".rowName", ".state"]) assert.match(rule(selector), /text-overflow:\s*ellipsis/, selector);
});

test("what is pressed is large enough for a finger", () => {
  for (const selector of [".back", ".outlined", ".toggle", ".undo", ".expense", ".spent"]) assert.ok(pixels(selector, "min-height") >= 44, selector);
  assert.ok(pixels(".plus", "width") >= 44 && pixels(".plus", "height") >= 44);
  assert.ok(Number(rule(".bands").match(/--row: (\d+)px/)[1]) >= 44);
  assert.ok(Number(rule(".bands", wide).match(/--row: clamp\((\d+)px/)[1]) >= 44);
});

test("on a very narrow phone the bands keep their room by leaving out the currency", () => {
  assert.match(whole, /@container \(max-width: 379px\) \{[^]*?\.currency \{ display: none; \}/);
});

test("every style of the page is used, and every used one is there", () => {
  const files = readdirSync(folder, { recursive: true }).filter((name) => name.endsWith(".tsx")).map((name) => readFileSync(new URL(name.replaceAll("\\", "/"), folder), "utf8"));
  const written = new Set([...whole.replace(/url\([^)]*\)/g, "").matchAll(/\.([a-z][a-zA-Z]*)/g)].map(([, one]) => one));
  const used = new Set(files.flatMap((source) => [...source.matchAll(/styles\.([a-zA-Z]+)/g)].map(([, one]) => one)));
  assert.ok(used.size > 20);
  assert.deepEqual([...written].filter((one) => !used.has(one)), [], "not used");
  assert.deepEqual([...used].filter((one) => !written.has(one)), [], "not written");
});

test("the budget has its line on the trip page before its amount comes, so the days below do not move", () => {
  const line = rule(".budgetLine", trip);
  assert.match(line, /min-height:\s*58px/);
  assert.match(rule(".budgetBand", trip), /height: 10px/);
  // A long amount shortens instead of taking a second line.
  assert.match(line, /white-space:\s*nowrap/);
});
