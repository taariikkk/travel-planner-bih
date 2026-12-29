import assert from "node:assert/strict";
import test from "node:test";
import { joinNames, text } from "./i18n.ts";
import { listWords } from "./word-list.ts";

const bs = { conjunction: "i", usesSerialComma: false };
const en = { conjunction: "and", usesSerialComma: true };

test("joins names the way each language does", () => {
  assert.equal(joinNames([], "bs"), "");
  assert.equal(joinNames(["rijeka"], "bs"), "rijeka");
  assert.equal(joinNames(["rijeka", "vino"], "bs"), "rijeka i vino");
  assert.equal(joinNames(["rijeka", "kultura", "vino"], "bs"), "rijeka, kultura i vino");
  assert.equal(joinNames(["rivers", "wine"], "en"), "rivers and wine");
  assert.equal(joinNames(["rivers", "culture", "wine"], "en"), "rivers, culture, and wine");
});

test("also in a browser that has no lists in Bosnian, like Chrome and Edge", () => {
  const { ListFormat } = Intl;
  Intl.ListFormat = class { format(names) { return names.join(", "); } };
  try {
    assert.equal(joinNames(["rijeka", "kultura", "vino"], "bs"), "rijeka, kultura i vino");
    assert.equal(text.bs.rec.place.suits(["season", "budget", "duration"]), "Odgovara sezoni, budžetu i trajanju.");
    assert.equal(text.bs.destinationPage.story.budgetExcludes(["accommodation", "transport"]), "Ne uključuje smještaj i prijevoz.");
  } finally {
    Intl.ListFormat = ListFormat;
  }
});

test("the sentence about the trip never begins a line with a comma", () => {
  // The words are buttons, and a browser may break the line right after a button: the comma has to belong to the word.
  const sentence = (language, words) => text[language].rec.trip.map(([before, after], index) => before + words[index] + after).join("");
  assert.equal(sentence("bs", ["10 dana", "u proljeće", "viši"]), "Imam 10 dana, putujem u proljeće, budžet je viši.");
  assert.equal(sentence("en", ["3 days", "in summer", "medium"]), "I have 3 days, I’m travelling in summer on a medium budget.");
  for (const language of ["bs", "en"]) for (const [before] of text[language].rec.trip) assert.doesNotMatch(before, /^[,.]/);
});

test("the words of a list that are drawn one by one read like any other list", () => {
  for (const language of ["bs", "en"]) for (const names of [["a"], ["a", "b"], ["a", "b", "c"]]) {
    assert.equal(listWords(names, text[language].rec.list).map(({ item, before, after }) => before + item + after).join(" "), joinNames(names, language));
  }
});

test("gives every word its own surroundings, so each can have its own colour", () => {
  assert.deepEqual(listWords(["rijeka", "kultura", "vino"], bs), [
    { item: "rijeka", before: "", after: "," },
    { item: "kultura", before: "", after: "" },
    { item: "vino", before: "i ", after: "" },
  ]);
  assert.deepEqual(listWords(["rivers", "culture", "wine"], en).map(({ after }) => after), [",", ",", ""]);
});
