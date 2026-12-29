import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { interestPhotos, photoCredit } from "../recommendations/interest-photos.ts";
import { text } from "./i18n.ts";
import { PHOTO, SENTENCE_SIZE, SPILL, WIDE_QUERY } from "./landscape-strips.ts";
import { PICTURE_SPILL } from "./places-layout.ts";
import { BUDGETS, INTERESTS, SEASONS } from "./recommendation-choice.ts";
import { PHONE_RIBBON, RIBBON } from "./ribbon-paths.ts";

const folder = new URL("../recommendations/", import.meta.url);
const wideFrom = Number(WIDE_QUERY.match(/min-width: (\d+)px/)[1]);
/** A stylesheet without its comments, and its parts: for a computer, for a phone and for less motion. */
function sheet(name) {
  const css = readFileSync(new URL(name, folder), "utf8").replace(/\/\*[^]*?\*\//g, "");
  const [normal, reduced] = css.split(/@media \(prefers-reduced-motion: reduce\) \{/);
  const [computer, phone] = normal.split(`@media (max-width: ${wideFrom - 1}px) {`);
  return { name, css, normal, reduced, computer, phone };
}
const choice = sheet("recommendations.module.css");
const places = sheet("places.module.css");
const { computer, phone } = choice;
/** What a selector says when it stands alone. */
const rule = (part, selector) => part.match(new RegExp(`(?:^|[};{])\\s*\\.${selector} \\{([^}]*)\\}`))?.[1] ?? "";

test("a computer turns into a phone at the same width in the stylesheets and in the script", () => {
  for (const { name, normal, phone: narrow } of [choice, places]) {
    assert.ok(narrow, `${name}: no @media (max-width: ${wideFrom - 1}px)`);
    for (const [, from] of normal.matchAll(/@media[^{]*min-width: (\d+)px/g)) assert.ok(Number(from) >= wideFrom, `${name}: a query from ${from}px mixes the two`);
  }
});

test("the ribbons and the pictures of the rows are as wide in the stylesheet as the script draws them", () => {
  assert.ok(rule(places.computer, "river path").includes(`stroke-width: ${RIBBON};`));
  assert.ok(rule(places.phone, "river path").includes(`stroke-width: ${PHONE_RIBBON};`));
  // On a phone the ribbons of the first place are drawn in the picture of the landscapes.
  assert.ok(rule(phone, "lines").includes(`stroke-width: ${PHONE_RIBBON};`));
  assert.ok(rule(places.computer, "strip").includes(`top: -${PICTURE_SPILL}px;`));
});

test("every style is used, and every used one is there", () => {
  const files = readdirSync(folder).filter((name) => name.endsWith(".tsx")).map((name) => readFileSync(new URL(name, folder), "utf8"));
  for (const { name, css } of [choice, places]) {
    const written = new Set([...css.replace(/url\([^)]*\)/g, "").matchAll(/\.([a-z][a-zA-Z]*)/g)].map(([, one]) => one));
    const used = new Set(files.filter((source) => source.includes(`from "./${name}"`)).flatMap((source) => [...source.matchAll(/styles\.([a-zA-Z]+)/g)].map(([, one]) => one)));
    assert.ok(used.size > 10, name);
    assert.deepEqual([...written].filter((one) => !used.has(one)), [], `${name}: not used`);
    assert.deepEqual([...used].filter((one) => !written.has(one)), [], `${name}: not written`);
  }
});

test("a landscape photo has the size the script scales, and its own colours", () => {
  assert.ok(rule(computer, "photo").includes(`width: ${PHOTO.width}px; height: ${PHOTO.height}px`));
  assert.ok(rule(computer, "photo").includes("filter: none"));
});

test("the picture reaches as far past its landscape as the script draws it", () => {
  assert.ok(rule(computer, "bands").includes(`--spill: ${SPILL.wide}px`));
  assert.ok(rule(phone, "bands").includes(`--spill: ${SPILL.phone}px`));
});

test("the sentence is measured in the size it starts with", () => {
  assert.ok(rule(computer, "want").includes(`font-size: ${SENTENCE_SIZE}px`));
});

test("everything stands still for people who asked for less motion", () => {
  for (const { name, normal, reduced } of [choice, places]) {
    const still = reduced.slice(0, reduced.indexOf("{ animation: none; transition: none; }")).split(",").map((selector) => selector.trim());
    const moving = [...normal.matchAll(/([^{}]+)\{[^{}]*(?:transition|animation): (?!none)[^{}]*\}/g)].flatMap(([, selectors]) => selectors.split(",")).map((selector) => selector.trim());
    assert.ok(moving.length > 5, name);
    for (const selector of moving) assert.ok(still.includes(selector), `${name}: ${selector} keeps moving`);
  }
});

test("every landscape has a light photo and a credit with its source and licence", () => {
  assert.deepEqual(Object.keys(interestPhotos), [...INTERESTS]);
  for (const [interest, { src, author, license, licenseUrl, url }] of Object.entries(interestPhotos)) {
    assert.ok(statSync(new URL(`../../public${src}`, import.meta.url)).size < 450 * 1024, `${interest} is too heavy`);
    assert.ok(author && license, `${interest} has no credit`);
    for (const link of [url, licenseUrl]) assert.match(link, /^https:\/\/(unsplash\.com|commons\.wikimedia\.org|creativecommons\.org)\//);
  }
});

test("both languages have words for every landscape, season and budget", () => {
  for (const language of ["bs", "en"]) {
    const { interestOptions, seasons, budgets, wantWords, seasonWords, budgetWords, landscapePhotos } = text[language].rec;
    for (const [options, values, words] of [[interestOptions, INTERESTS, wantWords], [seasons, SEASONS, seasonWords], [budgets, BUDGETS, budgetWords]]) {
      assert.deepEqual(options.map(([value]) => value), [...values]);
      for (const value of values) assert.ok(words[value], `${language}: ${value}`);
    }
    for (const interest of INTERESTS) assert.ok(landscapePhotos[interest], `${language}: photo of ${interest}`);
  }
});

const channel = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => [1, 3, 5].map((at) => channel(parseInt(hex.slice(at, at + 2), 16) / 255)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
const contrast = (one, other) => { const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b); return (high + 0.05) / (low + 0.05); };

test("the coloured words can be read on the night, and the lines can be told from it", () => {
  for (const [interest, { tint, line }] of Object.entries(interestPhotos)) {
    assert.ok(contrast(tint, "#10211d") >= 4.5, `${interest}: word`);
    assert.ok(contrast(line, "#10211d") >= 3, `${interest}: line`);
  }
});

test("a credit that needs two lines breaks after the author only", () => {
  assert.deepEqual(photoCredit("Foto", interestPhotos.vino).split(" "), ["Foto:\u00a0Piotr\u00a0Frydecki,", "CC\u00a0BY-SA\u00a03.0"]);
  assert.deepEqual(photoCredit("Photo", interestPhotos.planina).split(" "), ["Photo:\u00a0Sporisevic\u00a0Photography,", "Unsplash"]);
});
