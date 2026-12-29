import assert from "node:assert/strict";
import test from "node:test";
import {
  choiceQuery, clampDays, INTERESTS, readChoice, readPlace, recommendationRequest, savedInterests, START_CHOICE, toggleInterest,
} from "./recommendation-choice.ts";

const read = (query) => readChoice(new URLSearchParams(query));

test("offers nine interests, from the mountain to the sea", () => {
  assert.deepEqual(INTERESTS, ["planina", "priroda", "avantura", "rijeka", "historija", "kultura", "hrana", "vino", "more"]);
});

test("keeps what was picked in the order of the landscapes, whatever the order of the clicks", () => {
  const picked = ["vino", "rijeka", "kultura"].reduce((current, interest) => toggleInterest(current, interest), []);
  assert.deepEqual(picked, ["rijeka", "kultura", "vino"]);
  assert.deepEqual(toggleInterest(picked, "kultura"), ["rijeka", "vino"]);
});

test("reads only the interests it knows from the profile, in the same order", () => {
  assert.deepEqual(savedInterests([" Hrana ", "surfanje", "planina", "hrana"]), ["planina", "hrana"]);
  assert.deepEqual(savedInterests([]), []);
});

test("keeps the trip length a whole number of days between 1 and 14", () => {
  assert.equal(clampDays(0), 1);
  assert.equal(clampDays(20), 14);
  assert.equal(clampDays(3.6), 4);
  assert.equal(clampDays(Number.NaN), 3);
});

test("writes only what differs from the start into the address", () => {
  assert.equal(choiceQuery(START_CHOICE), "");
  assert.equal(choiceQuery({ ...START_CHOICE, interests: ["rijeka", "vino"] }), "?interests=rijeka,vino");
  assert.equal(choiceQuery({ interests: ["more"], days: 7, season: "winter", budget: "premium" }), "?interests=more&days=7&season=winter&budget=premium");
});

test("reads the same choice back from the address", () => {
  for (const choice of [
    START_CHOICE,
    { interests: ["planina", "more"], days: 1, season: "spring", budget: "budget" },
    { interests: [...INTERESTS], days: 14, season: "autumn", budget: "standard" },
  ]) assert.deepEqual(read(choiceQuery(choice)), choice);
});

test("keeps the open place in the address, so that the way back from it finds it open", () => {
  const choice = { ...START_CHOICE, interests: ["rijeka"], days: 5 };
  assert.equal(choiceQuery(choice, "jajacka-tvrdjava"), "?interests=rijeka&days=5&place=jajacka-tvrdjava");
  assert.equal(choiceQuery(choice, null), "?interests=rijeka&days=5");
  // Without an interest there are no places.
  assert.equal(choiceQuery({ ...choice, interests: [] }, "mostar"), "?days=5");
  assert.equal(readPlace(new URLSearchParams("interests=rijeka&place=jajacka-tvrdjava")), "jajacka-tvrdjava");
  for (const query of ["", "place=", "place=../trips", "place=Mostar%20grad"]) assert.equal(readPlace(new URLSearchParams(query)), null, query);
});

test("starts over when the address makes no sense", () => {
  assert.deepEqual(read("interests=foo,,%00&days=abc&season=monsoon&budget=luxury"), START_CHOICE);
  assert.equal(read("days=99").days, 14);
  assert.equal(read("days=").days, 3);
  assert.deepEqual(read("interests=vino,rijeka,vino").interests, ["rijeka", "vino"]);
});

test("asks the API with the interests of the page, not of the profile", () => {
  const choice = { interests: ["rijeka"], days: 5, season: "autumn", budget: "budget" };
  assert.deepEqual(recommendationRequest(choice, "en"), {
    budgetTier: "budget", travelDays: 5, season: "autumn", language: "en", interests: ["rijeka"],
  });
});
