import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import { WIDE } from "../(auth)/use-wide.ts";
import { BANK_REACH } from "./river-bank.ts";

const css = readFileSync(new URL("../(auth)/auth.module.css", import.meta.url), "utf8").replace(/\/\*[^]*?\*\//g, "");
const [normal, reduced] = css.split(/@media \(prefers-reduced-motion: reduce\) \{/);

test("the stylesheet gives the river the reach its banks are drawn with", () => {
  assert.equal(Number(css.match(/--reach:\s*(\d+)px/)?.[1]), BANK_REACH);
});

test("the river turns at the same width in the stylesheet and in the script", () => {
  const from = Number(WIDE.match(/min-width: (\d+)px/)[1]);
  assert.ok(css.includes(`@media (max-width: ${from - 1}px)`));
});

test("every transition stops for people who asked for less motion", () => {
  const list = reduced.slice(0, reduced.indexOf("{ transition: none; }")).split(",").map((selector) => selector.trim());
  const moving = [...normal.matchAll(/([^{}]+)\{[^{}]*transition:[^{}]*\}/g)]
    .flatMap(([, selectors]) => selectors.split(","))
    .map((selector) => selector.trim())
    // It only stops the browser from repainting autofilled fields.
    .filter((selector) => !selector.includes(":autofill"));
  assert.ok(moving.length > 10);
  for (const selector of moving) assert.ok(list.includes(selector), `${selector} keeps moving`);
});

test("the video stays light enough for a login screen", () => {
  assert.ok(statSync(new URL("../../public/auth-bih-helifilm.mp4", import.meta.url)).size < 3.6 * 1024 * 1024);
});
