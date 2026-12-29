import assert from "node:assert/strict";
import test from "node:test";
import { INTERESTS } from "./recommendation-choice.ts";
import { leadOf, whyOf } from "./place-sentences.ts";
import { listWords } from "./word-list.ts";
import { text } from "./i18n.ts";

const ALL = { season: true, budget: true, duration: true };
const NONE = { season: false, budget: false, duration: false };

/** The whole sentence, put together the way the page does it. */
function lead(language, hits, suits = ALL) {
  const { list, place, wantWords } = text[language].rec;
  const { before, words, after } = leadOf(hits, suits, place, wantWords);
  return before + listWords(words, list).map((part) => `${part.before}${part.item.word}${part.after}`).join(" ") + after;
}

const why = (language, facts, trip = { season: "summer", days: 3 }) =>
  whyOf({ suits: ALL, bestTime: null, stay: { minDays: 1, maxDays: 3 }, ...facts }, trip, text[language].rec.place);

test("a place that answers several interests says it brings them together", () => {
  assert.equal(lead("bs", ["rijeka", "kultura", "vino"]), "Rijeka, kultura i vino na istom mjestu.");
  assert.equal(lead("bs", ["planina", "more"]), "Planina i more na istom mjestu.");
  assert.equal(lead("en", ["rijeka", "kultura", "vino"]), "Rivers, culture, and wine in one place.");
  assert.equal(lead("en", ["hrana", "more"]), "Food and the sea in one place.");
});

test("every word keeps its interest, so it can have the colour of its landscape", () => {
  const { place, wantWords } = text.bs.rec;
  assert.deepEqual(leadOf(["rijeka", "vino"], ALL, place, wantWords).words, [{ interest: "rijeka", word: "Rijeka" }, { interest: "vino", word: "vino" }]);
});

test("a single interest is the reason to come, for each of the nine", () => {
  assert.deepEqual(INTERESTS.map((interest) => lead("bs", [interest])),
    ["Planina", "Priroda", "Avantura", "Rijeka", "Historija", "Kultura", "Hrana", "Vino", "More"].map((word) => `${word} je glavni razlog za dolazak.`));
  assert.equal(lead("en", ["rijeka"]), "Come for the rivers.");
  // The word already has its article.
  assert.equal(lead("en", ["more"]), "Come for the sea.");
});

test("a place outside the interests says what else it suits, and nothing that is not so", () => {
  assert.equal(lead("bs", []), "Odgovara sezoni, budžetu i trajanju.");
  assert.equal(lead("bs", [], { ...ALL, duration: false }), "Odgovara sezoni i budžetu.");
  assert.equal(lead("bs", [], { ...NONE, budget: true }), "Odgovara budžetu.");
  assert.equal(lead("bs", [], NONE), "Van tvog izbora, ali vrijedi pogledati.");
  assert.equal(lead("en", []), "It suits your season, budget, and trip length.");
  assert.equal(lead("en", [], { ...NONE, season: true }), "It suits your season.");
  assert.equal(lead("en", [], NONE), "Outside your choice, but worth a look.");
});

test("a trip that fits is told so", () => {
  assert.equal(why("bs", {}), "Ljeto je dobro doba za posjetu, a 3 dana su taman.");
  assert.equal(why("en", {}), "Summer is a good time to visit, and 3 days are just right.");
});

test("a trip outside the season or the usual stay hears when and for how long to come", () => {
  const facts = { suits: NONE, bestTime: "od juna do septembra", stay: { minDays: 3, maxDays: 5 } };
  assert.equal(why("bs", facts, { season: "winter", days: 1 }), "Najljepše je od juna do septembra, a obično se ostaje 3–5 dana.");
  assert.equal(why("en", { ...facts, bestTime: "from June to September" }, { season: "winter", days: 1 }),
    "It is at its best from June to September, and the usual stay is 3–5 days.");
  assert.equal(why("bs", { suits: NONE, bestTime: "ljeti", stay: { minDays: 1, maxDays: 1 } }, { season: "winter", days: 4 }), "Najljepše je ljeti, a obično se ostaje 1 dan.");
});

test("an unknown best time leaves only the stay, still a whole sentence", () => {
  assert.equal(why("bs", { suits: { ...ALL, season: false } }), "3 dana su taman.");
  assert.equal(why("bs", { suits: NONE }, { season: "winter", days: 9 }), "Obično se ostaje 1–3 dana.");
  assert.equal(why("en", { suits: NONE }, { season: "winter", days: 9 }), "The usual stay is 1–3 days.");
});

test("the days agree with their number", () => {
  const days = (language, count) => why(language, { suits: { ...ALL, season: false } }, { season: "summer", days: count });
  assert.deepEqual([1, 2, 5, 12, 14].map((count) => days("bs", count)), ["1 dan je taman.", "2 dana su taman.", "5 dana je taman.", "12 dana je taman.", "14 dana je taman."]);
  assert.deepEqual([1, 2].map((count) => days("en", count)), ["1 day is just right.", "2 days are just right."]);
});
