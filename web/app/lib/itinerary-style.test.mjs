import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../trips/[id]/itinerary.module.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const [normal, reduced] = css.split(/@media \(prefers-reduced-motion: reduce\) \{/);

/** The declarations of the rule with exactly this selector. */
function rule(selector) {
  const found = [...normal.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selectors]) => selectors.split(",").some((one) => one.trim() === selector));
  return found?.[2] ?? assert.fail(`no rule for ${selector}`);
}

test("every animation stops for people who asked for less motion", () => {
  const animated = [...normal.matchAll(/([^{};]+)\{[^{}]*animation:[^{}]*\}/g)].map(([, selector]) => selector.trim());
  assert.ok(animated.length > 0);
  // The same selector, because a shorter one would lose to it.
  for (const selector of animated) assert.ok(reduced.includes(`${selector} { animation: none; }`), `${selector} keeps moving`);
});

test("the walk and drive buttons are not cut off by the way they stand in", () => {
  const outside = rule(".modes").match(/margin-right:\s*-(\d+)px/)[1];
  assert.match(rule(".way"), /overflow:\s*hidden/);
  assert.equal(rule(".way").match(/padding-right:\s*(\d+)px/)?.[1], outside);
  assert.equal(rule(".way").match(/margin-right:\s*-(\d+)px/)?.[1], outside);
});
