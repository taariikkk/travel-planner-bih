import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => readFileSync(new URL(`../trips/[id]/${file}`, import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "").split(/@media \(prefers-reduced-motion: reduce\) \{/);
const [normal, reduced] = read("itinerary.module.css");
const [light] = read("day-light.module.css");
const [map] = read("trip-map.module.css");

/** The declarations of all rules with exactly this selector. */
function rule(selector, css = normal) {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(",").some((one) => one.trim() === selector));
  assert.ok(found.length > 0, `no rule for ${selector}`);
  return found.map(([, , declarations]) => declarations).join(";");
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

test("nothing around the days and the map gets a layer of its own", () => {
  // A dragged item would go under the next day, and the docked map would stand in its column instead of on the screen.
  for (const selector of [".itinerary", ".plan", ".mapSlot", ".day"]) {
    assert.doesNotMatch(rule(selector), /(?<![\w-])(transform|translate|scale|rotate|filter|backdrop-filter|isolation|contain|container|perspective|will-change|z-index|opacity):/, selector);
  }
});

test("a bed stands on the river of the day, under the same times as the places", () => {
  const columns = (selector) => rule(selector).match(/grid-template-columns:\s*([^;]+)/)[1].trim();
  assert.ok(columns(".stop").startsWith(columns(".stay")), "the columns of a bed and of a place are not the same");
  assert.equal(rule(".stay").match(/column-gap:\s*([^;]+)/)[1], rule(".stop").match(/column-gap:\s*([^;]+)/)[1]);
  // The foot of a day is a grid that keeps its content narrow.
  for (const selector of [".stay", ".dayFoot .way"]) assert.match(rule(selector), /justify-self:\s*stretch/, selector);
});

test("a bed is dark in a jade ring in the list and on the map, and limestone when it is looked at", () => {
  const colour = (declarations) => declarations.match(/background:\s*([^;]+)/)[1].trim();
  assert.equal(colour(rule(".mark[data-bed]")), colour(rule('.pin[data-bed] .number', map)));
  assert.equal(colour(rule(".stay[data-on] .mark[data-bed]")), colour(rule('.pin[data-on] .number', map)));
  // Both rules on the map are equally strong, so the one that lights a pin has to come last.
  assert.ok(map.indexOf(".pin[data-on] .number") > map.indexOf(".pin[data-bed] .number"));
});

test("a stop that is lit in the sky of a day stays under an item that is dragged over it", () => {
  assert.match(rule(".block[data-on]", light), /z-index:/);
  assert.match(rule(".sky", light), /isolation:\s*isolate/);
});

test("the weather has its line before it comes, so nothing below it moves", () => {
  assert.match(rule(".light .weather", light), /min-height:\s*22px/);
});

test("the name of the stop under the mouse is not covered by the mark of now", () => {
  const layer = (selector) => Number(rule(selector, light).match(/z-index:\s*(\d+)/)?.[1] ?? 0);
  assert.ok(layer(".block:hover") > layer(".now"));
});
