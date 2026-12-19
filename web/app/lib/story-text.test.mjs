import assert from "node:assert/strict";
import test from "node:test";
import { foldStory, previewParagraphs, seasonStates, splitLede, STORY_COLLAPSE_CHARS } from "../destinations/[slug]/story-text.ts";

const sentence = (words) => Array.from({ length: words }, (_, index) => `riječ${index}`).join(" ");

test("a short first paragraph becomes the lede", () => {
  assert.deepEqual(splitLede("Mostar leži na Neretvi."), { lede: "Mostar leži na Neretvi.", body: [] });
});

test("with two paragraphs the first is the lede and the second the body", () => {
  assert.deepEqual(splitLede("Prvi pasus.\n\nDrugi pasus o gradu."), { lede: "Prvi pasus.", body: ["Drugi pasus o gradu."] });
  assert.deepEqual(splitLede("  Prvi.  \nDrugi.\n\n\nTreći.  "), { lede: "Prvi.", body: ["Drugi.", "Treći."] });
});

test("a long paragraph is split at its first real sentence", () => {
  const first = `Grad je poznat po mostu koji spaja dvije obale rijeke ${sentence(4)}.`;
  const rest = `Drugi dio teksta ${sentence(60)}.`;
  assert.deepEqual(splitLede(`${first} ${rest}`), { lede: first, body: [rest] });
});

test("abbreviations and initials do not end the lede", () => {
  const first = `Grad je poznat po znamenitostima, npr. Stari most je simbol koji svi znaju ${sentence(3)}.`;
  const rest = `Drugi dio teksta ${sentence(60)}.`;
  assert.deepEqual(splitLede(`${first} ${rest}`), { lede: first, body: [rest] });
  const initials = `Most je opisao putopisac J. Smith u knjizi o putovanjima po Balkanu ${sentence(3)}.`;
  assert.deepEqual(splitLede(`${initials} ${rest}`), { lede: initials, body: [rest] });
  const saint = `Crkva je posvećena sv. Antunu i stoji na brdu iznad grada ${sentence(3)}.`;
  assert.deepEqual(splitLede(`${saint} ${rest}`), { lede: saint, body: [rest] });
});

test("a long text without a usable sentence boundary has no lede", () => {
  const text = sentence(80);
  assert.ok(text.length > 320);
  assert.deepEqual(splitLede(text), { lede: "", body: [text] });
});

test("an empty text has neither lede nor body", () => {
  assert.deepEqual(splitLede(""), { lede: "", body: [] });
  assert.deepEqual(splitLede("  \n\n "), { lede: "", body: [] });
});

test("seasonStates lists the four seasons in calendar order", () => {
  assert.deepEqual(seasonStates(["winter", "summer"]), [
    { season: "spring", active: false },
    { season: "summer", active: true },
    { season: "autumn", active: false },
    { season: "winter", active: true },
  ]);
  assert.ok(seasonStates(null).every((state) => !state.active));
  assert.equal(seasonStates(undefined).length, 4);
  assert.equal(STORY_COLLAPSE_CHARS, 900);
});

test("previewParagraphs keeps whole paragraphs until the preview length is reached", () => {
  const body = ["a".repeat(250), "b".repeat(250), "c".repeat(250), "d".repeat(250)];
  assert.equal(previewParagraphs(body, 600), 3);
  assert.equal(previewParagraphs(["x".repeat(2000), "y"], 600), 1);
  assert.equal(previewParagraphs(["short"], 600), 1);
  assert.equal(previewParagraphs([], 600), 0);
});

test("foldStory leaves a short body unfolded", () => {
  const body = ["a".repeat(400), "b".repeat(400)];
  assert.deepEqual(foldStory(body), { foldable: false, shown: body, rest: [] });
});

test("foldStory folds a long body after whole preview paragraphs", () => {
  const body = ["a".repeat(250), "b".repeat(250), "c".repeat(250), "d".repeat(250)];
  assert.deepEqual(foldStory(body), { foldable: true, shown: body.slice(0, 3), rest: body.slice(3) });
});

test("foldStory does not fold when nothing would be hidden behind the button", () => {
  const single = ["x".repeat(1500)];
  assert.deepEqual(foldStory(single), { foldable: false, shown: single, rest: [] });
  const covered = ["a".repeat(500), "b".repeat(500)];
  assert.deepEqual(foldStory(covered), { foldable: false, shown: covered, rest: [] });
});
