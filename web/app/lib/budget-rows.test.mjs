import assert from "node:assert/strict";
import test from "node:test";
import { planState } from "./budget.ts";
import { headsForSide, listHeight, ROWS, rowHeights, rowSum, rowTops, rowWords, scrollToRow } from "./budget-rows.ts";
import { tripTiming } from "./dashboard.ts";
import { formatRowSum, formatTripState } from "./i18n.ts";
import { groupTrips } from "./trips.ts";

const TODAY = "2026-12-31";
const trip = (tripId, startDate, endDate) => ({ tripId, startDate, endDate, updatedAt: "2026-12-01T10:00:00Z" });
const sum = (list) => list.reduce((total, one) => total + one, 0);

/* ---------- Heights ---------- */

test("the first row gives as much as another one takes, so the list keeps its height", () => {
  assert.deepEqual(rowHeights(4, 0, true), [372, 106, 106, 106]);
  assert.deepEqual(rowHeights(4, 2, true), [272, 106, 206, 106]);
  for (const count of [1, 2, 6, 50]) {
    for (let chosen = 0; chosen < count; chosen += 1) {
      assert.equal(sum(rowHeights(count, chosen, true)) + (count - 1) * ROWS.wide.gap, listHeight(count, true), `${chosen} of ${count}`);
    }
  }
});

test("on a phone nothing is pointed at, so no row grows", () => {
  assert.deepEqual(rowHeights(3, 2, false), [236, 104, 104]);
  assert.equal(listHeight(3, false), 236 + 2 * (104 + 8));
});

test("no trips take no room", () => {
  assert.deepEqual(rowHeights(0, 0, true), []);
  assert.equal(listHeight(0, true), 0);
});

test("each row stands under the one before it", () => {
  assert.deepEqual(rowTops([272, 106, 206], true), [0, 281, 396]);
  assert.deepEqual(rowTops([236, 104], false), [0, 244]);
});

/* ---------- Words on a row ---------- */

test("the words stand where the design puts them, from a low row to the first one", () => {
  const low = rowWords({ height: 106, first: false, narrow: false });
  assert.deepEqual(low, { scale: 0.5, width: Infinity, name: 55 - 72, state: 65, sum: 33 });
  const open = rowWords({ height: 372, first: true, narrow: false });
  assert.deepEqual(open, { scale: 1, width: Infinity, name: 310 - 72, state: 320, sum: 317 });
  const phone = rowWords({ height: 104, first: false, narrow: true });
  assert.deepEqual(phone, { scale: 0.86, width: Infinity, name: 63 - 36, state: 71, sum: 66 });
});

test("the words of the first row stay at its foot while it gives room to another one", () => {
  const { name, state, scale } = rowWords({ height: 272, first: true, narrow: false });
  assert.deepEqual([name, state], [210 - 72, 220]);
  assert.ok(scale > 0.8 && scale < 1);
});

test("a name gets smaller before it runs into the amount, and never too small to read", () => {
  const long = { height: 106, first: false, narrow: false, nameWidth: 1400, sumWidth: 120, room: 598 };
  const { scale, width } = rowWords(long);
  assert.equal(scale * 72, 24);
  assert.ok(width < 1400 && Math.abs(scale * width - (598 - 120 - 24)) < 0.01, "cut with an ellipsis rather than made unreadable");
  const fits = rowWords({ ...long, nameWidth: 1000 });
  assert.ok(Math.abs(fits.scale * 1000 - (598 - 120 - 24)) < 0.01);
  // On an open row the amount stands below the name, which then has the whole width.
  const open = rowWords({ ...long, height: 372, first: true, nameWidth: 1000 });
  assert.ok(Math.abs(open.scale * 1000 - 598) < 0.01);
});

/* ---------- What a row says ---------- */

test("the rows come in the order of the trips page", () => {
  const trips = [trip("past", "2026-05-01", "2026-05-03"), trip("undated", null, null), trip("later", "2027-03-01", "2027-03-03"), trip("soon", "2027-01-02", "2027-01-03"), trip("now", "2026-12-28", "2027-01-03")];
  assert.deepEqual(groupTrips(trips, TODAY).flatMap((group) => group.trips).map(({ tripId }) => tripId), ["now", "soon", "later", "undated", "past"]);
});

test("a row says where its trip stands", () => {
  const state = (startDate, endDate, language, dayCount = 7) => formatTripState(tripTiming({ startDate, endDate }, TODAY), dayCount, language);
  assert.equal(state("2026-12-28", "2027-01-03", "bs"), "U toku, 4. dan od 7");
  assert.equal(state("2026-12-28", "2027-01-03", "en"), "Under way, day 4 of 7");
  assert.equal(state("2026-12-31", "2027-01-06", "bs"), "Počinje danas");
  assert.equal(state("2027-01-01", "2027-01-07", "bs"), "Počinje sutra");
  assert.equal(state("2027-02-22", "2027-02-28", "bs"), "Počinje za 53 dana");
  assert.equal(state("2027-01-21", "2027-01-28", "bs"), "Počinje za 21 dan");
  assert.equal(state("2026-12-31", "2027-01-06", "en"), "Starts today");
  assert.equal(state("2027-01-01", "2027-01-07", "en"), "Starts tomorrow");
  assert.equal(state("2027-02-22", "2027-02-28", "en"), "Starts in 53 days");
  assert.equal(state(null, null, "bs"), "Bez datuma");
  assert.equal(state("2026-05-01", "2026-05-03", "bs"), "Prošlo");
});

test("a row says what was spent, and what of", () => {
  const says = (plannedKm, totalKm, past = false) => rowSum(planState(plannedKm, totalKm), { plannedKm, totalKm }, past ? { kind: "past" } : { kind: "undated" });
  assert.deepEqual(says(1400, 952.3), { kind: "of-plan", amountKm: 952.3, plannedKm: 1400 });
  assert.deepEqual(says(400, 400), { kind: "of-plan", amountKm: 400, plannedKm: 400 });
  assert.deepEqual(says(900, 0), { kind: "only-plan", plannedKm: 900 });
  assert.deepEqual(says(900, 0, true), { kind: "only-plan", plannedKm: 900 });
  assert.deepEqual(says(null, 0), { kind: "nothing" });
  assert.deepEqual(says(null, 72.5), { kind: "no-plan", amountKm: 72.5 });
  assert.deepEqual(says(380, 410), { kind: "over", amountKm: 410, plannedKm: 380, overKm: 30 });
  assert.deepEqual(says(350, 268.4, true), { kind: "past", amountKm: 268.4, plannedKm: 350, leftKm: 81.6 });
});

test("the amounts of a row are words, and shorter ones where there is no room", () => {
  const says = (plannedKm, totalKm, language = "bs", past = false) => {
    const own = rowSum(planState(plannedKm, totalKm), { plannedKm, totalKm }, past ? { kind: "past" } : { kind: "undated" });
    return [formatRowSum(own, language), formatRowSum(own, language, true)];
  };
  assert.deepEqual(says(1400, 952.3), [["952,30 KM", "od 1.400 KM"], ["952,30 od 1.400 KM", null]]);
  assert.deepEqual(says(900, 0), [["Plan 900 KM", "ništa potrošeno"], ["Plan 900 KM", null]]);
  assert.deepEqual(says(null, 0), [["Bez plana", "ništa potrošeno"], ["Bez plana", null]]);
  assert.deepEqual(says(null, 72.5), [["72,50 KM", "bez plana"], ["72,50 KM", null]]);
  assert.deepEqual(says(380, 410), [["410 KM", "30 KM preko plana"], ["410 od 380 KM", null]]);
  assert.deepEqual(says(350, 268.4, "bs", true), [["268,40 KM", "od 350 KM, ostalo 81,60"], ["268,40 od 350 KM", null]]);
  assert.deepEqual(says(1400, 952.3, "en"), [["952.30 BAM", "of 1,400 BAM"], ["952.30 of 1,400 BAM", null]]);
  assert.deepEqual(says(350, 268.4, "en", true)[0], ["268.40 BAM", "of 350 BAM, 81.60 left"]);
  assert.deepEqual(says(380, 410, "en")[0], ["410 BAM", "30 BAM over the plan"]);
});

/* ---------- The mouse ---------- */

test("a mouse on its way to the budget beside the list does not choose the rows it crosses", () => {
  const side = { edge: 674, top: 90, bottom: 880 };
  assert.equal(headsForSide({ x: 300, y: 800, dx: 12, dy: -9 }, side), true, "from a low row up to the button");
  assert.equal(headsForSide({ x: 300, y: 500, dx: 0, dy: -9 }, side), false, "along the list");
  assert.equal(headsForSide({ x: 300, y: 500, dx: 1, dy: 20 }, side), false, "nearly along the list");
  assert.equal(headsForSide({ x: 300, y: 500, dx: -8, dy: 1 }, side), false, "away from it");
  assert.equal(headsForSide({ x: 300, y: 500, dx: 0, dy: 0 }, side), false, "standing still");
});

test("the trip that was open can be seen in the list again", () => {
  const list = { top: 0, heights: [272, 106, 106, 206, 106], wide: true, screen: 765 };
  assert.equal(scrollToRow({ ...list, index: 1, last: 0 }), 0, "it is there");
  assert.equal(scrollToRow({ ...list, index: 3, last: 0 }), 0, "whole");
  assert.equal(scrollToRow({ ...list, index: 4, last: 60 }), 726 - (765 - 106) / 2, "in the middle, since a part of it was below");
  assert.equal(scrollToRow({ ...list, index: 2, last: 340 }), 396 - (765 - 106) / 2, "the header covers the upper end");
  assert.equal(scrollToRow({ ...list, index: 1, last: 500 }), 0, "never above the page");
  assert.equal(scrollToRow({ ...list, index: 0, last: 0 }), 0, "the first one is meant to be under the header");
  // On a phone the list begins below the first budget.
  const phone = { top: 700, heights: [236, 104, 104], wide: false, screen: 844 };
  assert.equal(scrollToRow({ ...phone, index: 0, last: 0 }), 700 - (844 - 236) / 2);
  assert.equal(scrollToRow({ ...phone, index: 0, last: 500 }), 500);
});
