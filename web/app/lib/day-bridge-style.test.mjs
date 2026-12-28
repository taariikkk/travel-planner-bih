import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bridgeLayout } from "./day-bridge.ts";

const read = (file) => readFileSync(new URL(`../components/trips/${file}`, import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const [normal, reduced] = read("day-bridge.module.css").split(/@media \(prefers-reduced-motion: reduce\) \{/);
const [bridge, body] = [read("day-bridge.tsx"), read("bridge-body.tsx")];

/** The declarations of all rules with exactly this selector. */
function rule(selector, css = normal) {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) => selectors.split(",").some((one) => one.trim() === selector));
  assert.ok(found.length > 0, `no rule for ${selector}`);
  return found.map(([, , declarations]) => declarations).join(";");
}

test("the drawing is hidden from screen readers, because the days beside it say the same", () => {
  assert.match(bridge, /<svg[^>]*aria-hidden="true"/);
  assert.doesNotMatch(body, /aria-label|role=/);
});

test("the words of a day stand in the column of its arch", () => {
  assert.match(bridge, /left: column\.x \+ outer, width: column\.width/);
  assert.match(rule(".day"), /position:\s*absolute/);
  assert.match(rule(".day"), /padding:\s*0/);
  assert.doesNotMatch(rule(".day"), /margin|(?<!-)width/);
});

test("the place of the bridge is kept before its width is known", () => {
  const kept = (css) => Number(css.match(/min-height:\s*(\d+)px/)[1]);
  const phone = normal.slice(normal.indexOf("@media (max-width: 719px)"));
  const labels = Number(bridge.match(/LABELS = (\d+)/)[1]);
  assert.equal(kept(rule(".bridge")), bridgeLayout({ width: 1240, days: 4, compact: false }).height + labels);
  assert.equal(kept(phone), bridgeLayout({ width: 328, days: 4, compact: true }).height + labels);
});

test("nothing animates a size, or the page around the bridge would move", () => {
  const moved = [...normal.matchAll(/transition:([^;}]+)/g)].flatMap(([, list]) => list.split(/,(?![^(]*\))/)).map((one) => one.trim().split(/\s+/)[0]).filter((one) => one !== "none");
  assert.ok(moved.length > 0);
  for (const property of moved) assert.ok(["transform", "opacity", "color", "fill", "stroke", "stroke-opacity"].includes(property), property);
});

test("everything that moves by itself stops for people who asked for less motion", () => {
  const moving = [...normal.matchAll(/([^{};]+)\{[^{}]*(?:transition|animation):(?!\s*none)[^{}]*\}/g)].flatMap(([, selectors]) => selectors.split(",")).map((selector) => selector.trim());
  assert.ok(moving.length > 0);
  for (const selector of moving) assert.match(rule(selector, reduced), /(?:transition|animation):\s*none/, selector);
  assert.match(bridge, /useReducedMotion\(\)/);
});

test("days are tabs only when there is a panel they change, otherwise buttons that lead to a day", () => {
  assert.match(bridge, /role: "tablist"/);
  assert.match(bridge, /role: "group"/);
  assert.match(bridge, /"aria-current": isSelected/);
});
