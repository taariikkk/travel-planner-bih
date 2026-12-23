import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { LINE_HIDDEN } from "../components/tok/motion-presets.ts";

const app = new URL("../", import.meta.url);
const css = readFileSync(new URL("components/tok/tok.module.css", app), "utf8");
const mask = css.match(/\.lineMask\s*\{([^}]*)\}/)[1];

// Fraunces 400 at display size, in em: line metrics (hhea) and the tallest and deepest letters, both styles.
const ASCENT = 0.978;
const DESCENT = 0.255;
const CARON_TOP = 0.88;
const DESCENDER = 0.247;
/** Line heights of the masked titles, tightest to loosest. */
const LINE_HEIGHTS = [0.9, 0.92, 0.94, 0.96, 0.98, 1];

/** How far letters reach past the line box above and below. */
function overshoot(lineHeight) {
  const baseline = (lineHeight - ASCENT - DESCENT) / 2 + ASCENT;
  return { above: CARON_TOP - baseline, below: DESCENDER - (lineHeight - baseline) };
}

function insets() {
  const [, top, , bottom] = mask.match(/clip-path:\s*inset\(-([\d.]+)em -([\d.]+)em -([\d.]+)em\)/) ?? assert.fail(`no em insets in: ${mask}`);
  return { top: Number(top), bottom: Number(bottom) };
}

test("the title mask leaves room for carons and descenders", () => {
  assert.doesNotMatch(mask, /overflow:\s*hidden/);
  const { top, bottom } = insets();
  for (const lineHeight of LINE_HEIGHTS) {
    const { above, below } = overshoot(lineHeight);
    assert.ok(top >= above, `caron cut at line-height ${lineHeight}: ${above.toFixed(3)}em`);
    assert.ok(bottom >= below, `descender cut at line-height ${lineHeight}: ${below.toFixed(3)}em`);
  }
});

test("a title line starts fully below its mask", () => {
  const { bottom } = insets();
  for (const lineHeight of LINE_HEIGHTS) {
    const shift = (Number.parseFloat(LINE_HIDDEN) / 100) * lineHeight;
    assert.ok(shift >= lineHeight + bottom + overshoot(lineHeight).above, `letters peek out at line-height ${lineHeight}`);
  }
});

test("every masked title starts from LINE_HIDDEN", () => {
  const files = readdirSync(app, { recursive: true }).filter((name) => name.endsWith(".tsx"));
  const masked = files.map((name) => [name, readFileSync(new URL(name.replaceAll("\\", "/"), app), "utf8")]).filter(([, source]) => source.includes("tok.lineMask"));
  assert.ok(masked.length > 0);
  for (const [name, source] of masked) {
    const line = source.slice(source.indexOf("tok.line}"), source.indexOf("tok.line}") + 300);
    assert.match(line, /LINE_HIDDEN/, name);
    assert.doesNotMatch(line, /"1\d\d%"/, name);
  }
});
