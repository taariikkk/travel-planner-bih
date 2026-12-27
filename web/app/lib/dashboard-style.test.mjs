import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (file) => readFileSync(new URL(`../dashboard/${file}`, import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "").replaceAll("\r\n", "\n");
const [HELD] = read("use-scene.ts").match(/\(prefers-reduced-motion: no-preference\)[^"]+/);

/** What is inside a media block. */
function inside(css, query) {
  const start = css.indexOf(`@media ${query} {`);
  assert.ok(start >= 0, `no block for ${query}`);
  return css.slice(start, css.indexOf("\n}", start));
}

test("the scenes hold the screen exactly when the script moves them", () => {
  for (const file of ["day-scene.module.css", "saved-feature.module.css"]) {
    const css = read(file);
    assert.match(inside(css, HELD), /position: sticky; top: 0/, file);
    assert.equal(css.split("position: sticky").length, 2, `${file} holds the screen somewhere else too`);
  }
});

test("nothing around the scenes takes the scrolling from them", () => {
  // A box with `overflow: hidden` becomes the one that scrolls, and a sticky scene inside it never moves.
  for (const [file, selector] of [["dashboard.module.css", ".page"], ["day-scene.module.css", ".stage"], ["saved-feature.module.css", ".stage"]]) {
    const [, rule] = read(file).match(new RegExp(`(?:^|\\n)\\${selector} \\{([^}]*)\\}`));
    assert.match(rule, /overflow(?:-x)?: clip/, `${file} ${selector}`);
    assert.doesNotMatch(rule, /overflow(?:-[xy])?: (?:hidden|auto|scroll)/, `${file} ${selector}`);
  }
});

test("every heart and every link of the overview is large enough for a finger", () => {
  const css = read("dashboard.module.css");
  assert.match(css, /\.heart \{[^}]*width: 44px; height: 44px/);
  assert.match(css, /\.link \{[^}]*min-height: 44px/);
});

test("every selector has a class of its own, or the production build stops", () => {
  for (const file of readdirSync(new URL("../dashboard/", import.meta.url)).filter((name) => name.endsWith(".module.css"))) {
    for (const [, selectors] of read(file).matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)) {
      if (/^(?:from|to|[\d.%,\s]+)$/.test(selectors.trim())) continue;
      // Commas inside :is() do not start another selector.
      for (const selector of selectors.split(/,(?![^(]*\))/)) assert.match(selector, /\.[a-z]/i, `${file}: ${selector.trim()}`);
    }
  }
});
