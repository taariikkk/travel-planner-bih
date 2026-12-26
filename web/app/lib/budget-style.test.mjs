import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "").split(/@media \(prefers-reduced-motion: reduce\) \{/);
const [normal, reduced] = read("trips/[id]/budget/budget.module.css");
const [overview, overviewReduced] = read("budget/budgets.module.css");
const [trip] = read("trips/[id]/trip.module.css");

/** The declarations of all rules with exactly this selector. */
function rule(selector, css = normal) {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(",").some((one) => one.trim() === selector));
  assert.ok(found.length > 0, `no rule for ${selector}`);
  return found.map(([, , declarations]) => declarations).join(";");
}

test("everything that moves stops for people who asked for less motion", () => {
  for (const [css, still] of [[normal, reduced], [overview, overviewReduced]]) {
    const moving = [...css.matchAll(/([^{};]+)\{[^{}]*(?:transition|animation):[^{}]*\}/g)].flatMap(([, selectors]) => selectors.split(",")).map((selector) => selector.trim());
    assert.ok(moving.length > 0);
    const stopped = still.slice(0, still.indexOf("{")).split(",").map((selector) => selector.trim());
    assert.match(still, /\{ transition: none; \}/);
    for (const selector of moving) assert.ok(stopped.includes(selector), `${selector} keeps moving`);
  }
});

test("a long name breaks, an amount never does", () => {
  for (const selector of [".back", ".expenseName"]) assert.match(rule(selector), /overflow-wrap:\s*anywhere/, selector);
  for (const selector of [".total", ".amount"]) assert.match(rule(selector), /white-space:\s*nowrap/, selector);
  assert.match(rule(".rowTitle", overview), /overflow-wrap:\s*anywhere/);
});

test("the total shrinks to its column, so fifty million still fits a phone", () => {
  assert.match(rule(".figures"), /container-type:\s*inline-size/);
  assert.match(rule(".total"), /font-size:[^;]*cqi[^;]*var\(--chars\)/);
});

test("what is pressed is large enough for a finger", () => {
  for (const selector of [".back", ".choice", ".toggle", ".expense"]) {
    assert.ok(Number(rule(selector).match(/min-height:\s*(\d+)px/)?.[1]) >= 44, selector);
  }
});

test("the budget has its line on the trip page before its amount comes, so the days below do not move", () => {
  const line = rule(".budgetLine", trip);
  assert.match(line, /min-height:\s*44px/);
  // A long amount shortens instead of taking a second line.
  assert.match(line, /white-space:\s*nowrap/);
});
