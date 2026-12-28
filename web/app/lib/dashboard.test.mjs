import assert from "node:assert/strict";
import test from "node:test";
import { planState } from "./budget.ts";
import { bridgeDays, firstName, greetingAt, nextStop, plannedDays, readings, savedCloseBy, savedFeature, savedLists, stopsOver, travellerOf, tripTiming } from "./dashboard.ts";
import { formatDayOfMonth, formatLongDay, text } from "./i18n.ts";
import { destinationOfDay } from "./itinerary.ts";
import { addDays, endDateFor, groupTrips, tripsAhead } from "./trips.ts";

const TODAY = "2026-12-26";

let serial = 0;
const place = (name, latitude = 43.34, longitude = 17.81) => ({ id: `place-${name}`, name, category: "historic", latitude, longitude });
const item = (fields = {}) => ({ id: `item-${++serial}`, order: 0, place: place("Stari most"), title: null, startTime: null, durationMinutes: null, travelMode: null, notes: null, ...fields });
const stay = (name = "Motel Neretva") => ({ id: `stay-${name}`, name, type: "hotel", latitude: 43.34, longitude: 17.8 });
const town = (name, latitude, longitude, photo = true) => ({
  id: name, slug: name.toLowerCase(), name, type: "grad", region: "Federacija BiH", latitude, longitude,
  imageUrl: photo ? `https://upload.wikimedia.org/${name}.jpg` : null, imageAttribution: photo ? { author: "A", license: "CC BY 4.0", url: "https://commons.wikimedia.org/x" } : null,
});

/** `days`: how many items each day has; `nights`: which of them have a stay. */
function trip({ start = null, days, nights = [], destinations = [town("Mostar", 43.34, 17.81)] }) {
  return {
    id: "trip", title: "Hercegovina", travelers: 2, updatedAt: "2026-12-01T10:00:00Z", createdAt: "2026-12-01T10:00:00Z",
    startDate: start, endDate: start && endDateFor(start, days.length), dayCount: days.length, destinations,
    days: days.map((count, index) => ({
      id: `day-${index + 1}`, dayNumber: index + 1, date: start && addDays(start, index),
      accommodation: nights.includes(index + 1) ? stay() : null, items: Array.from({ length: count }, (_, order) => item({ order })),
    })),
  };
}
const starting = (inDays, days, more = {}) => trip({ start: addDays(TODAY, inDays), days, ...more });
const money = (totalKm, plannedKm) => planState(plannedKm, totalKm);

test("greets by the hour of the visitor's own clock", () => {
  const greet = (hour) => greetingAt(hour);
  assert.deepEqual([0, 3, 4, 10, 11, 17, 18, 23].map(greet), ["evening", "evening", "morning", "morning", "day", "day", "evening", "evening"]);
});

test("calls people by their first name, and nobody by an empty one", () => {
  assert.equal(firstName("Amra Begić"), "Amra");
  assert.equal(firstName("  Ana-Marija   Kovač "), "Ana-Marija");
  assert.equal(firstName("   "), null);
  assert.equal(firstName(undefined), null);
});

test("knows where a trip stands on its first, its last and the day after its last", () => {
  assert.deepEqual(tripTiming(trip({ days: [0] }), TODAY), { kind: "undated" });
  assert.deepEqual(tripTiming(starting(1, [0, 0]), TODAY), { kind: "upcoming", daysUntil: 1, monthsUntil: null });
  assert.deepEqual(tripTiming(starting(0, [0, 0, 0]), TODAY), { kind: "current", currentDay: 1 });
  assert.deepEqual(tripTiming(starting(-2, [0, 0, 0]), TODAY), { kind: "current", currentDay: 3 });
  assert.deepEqual(tripTiming(starting(-3, [0, 0, 0]), TODAY), { kind: "past" });
  // Across the night in which the clock is moved.
  assert.deepEqual(tripTiming({ startDate: "2027-03-30", endDate: "2027-03-31" }, "2027-03-26"), { kind: "upcoming", daysUntil: 4, monthsUntil: null });
});

test("a departure is near in days and far in months", () => {
  assert.deepEqual([13, 59, 60, 92].map((days) => tripTiming(starting(days, [0]), TODAY).monthsUntil), [null, null, 2, 3]);
  const bs = text.bs.dashboard.soon;
  const en = text.en.dashboard.soon;
  const soon = (one) => [bs(tripTiming(one, TODAY)), en(tripTiming(one, TODAY))];
  assert.deepEqual(soon(starting(1, [0])), ["sutra", "tomorrow"]);
  assert.deepEqual(soon(starting(2, [0])), ["za 2 dana", "in 2 days"]);
  assert.deepEqual(soon(starting(13, [0])), ["za 13 dana", "in 13 days"]);
  assert.deepEqual(soon(starting(21, [0])), ["za 21 dan", "in 21 days"]);
  assert.deepEqual(soon(starting(92, [0])), ["za 3 mjeseca", "in 3 months"]);
  assert.deepEqual(soon(starting(152, [0])), ["za 5 mjeseci", "in 5 months"]);
  assert.deepEqual(soon(starting(0, [0])), ["u toku", "under way"]);
  assert.deepEqual(soon(trip({ days: [0] })), ["bez datuma", "no dates"]);
});

test("the status says what matters next, and that nothing is missing only when nothing is", () => {
  const { status } = text.bs.dashboard;
  assert.equal(status(tripTiming(starting(13, [1, 1, 1, 1]), TODAY), 4, false), "Još 13 dana do polaska");
  assert.equal(status(tripTiming(starting(13, [1, 1, 1, 1]), TODAY), 4, true), "Još 13 dana do polaska, sve je spremno");
  assert.equal(status(tripTiming(starting(1, [1]), TODAY), 1, false), "Polazak je sutra");
  assert.equal(status(tripTiming(starting(-1, [1, 1, 1, 1]), TODAY), 4, true), "Danas je 2. od 4 dana");
  assert.equal(status(tripTiming(starting(0, [1]), TODAY), 1, true), "Danas je dan puta");
  assert.equal(status(tripTiming(trip({ days: [1] }), TODAY), 1, true), "Još bez datuma");
  assert.equal(text.en.dashboard.status(tripTiming(starting(-1, [1, 1, 1, 1]), TODAY), 4, true), "Today is day 2 of 4");
  assert.equal(text.en.dashboard.status(tripTiming(starting(13, [1]), TODAY), 1, true), "13 days until you leave, all set");
});

test("the arches carry their date, their items, their night and whether they are behind the traveller", () => {
  const days = bridgeDays(starting(-1, [2, 0, 1], { nights: [1] }), TODAY);
  assert.deepEqual(days.map(({ dayNumber, itemCount, stay: night, past }) => [dayNumber, itemCount, night, past]), [[1, 2, "Motel Neretva", true], [2, 0, null, false], [3, 1, null, false]]);
  assert.equal(days[1].date, TODAY);
  assert.ok(bridgeDays(starting(3, [1, 1]), TODAY).every(({ past }) => !past));
  assert.ok(bridgeDays(trip({ days: [1, 1] }), TODAY).every(({ past, date }) => !past && date === null));
  // Without a today nothing is over: the page behind a link has no traveller.
  assert.ok(bridgeDays(starting(-1, [2, 0, 1]), null).every(({ past }) => !past));
});

test("the light waits before the trip, crosses today's arch on it and is nowhere without dates", () => {
  assert.deepEqual(travellerOf(tripTiming(starting(13, [1]), TODAY), 800), { daysUntil: 13 });
  assert.deepEqual(travellerOf(tripTiming(starting(0, [1]), TODAY), 720), { currentDay: 1, dayShare: 0.5 });
  assert.equal(travellerOf(tripTiming(trip({ days: [1] }), TODAY), 720), null);
});

test("readings count the planned days and the nights with a stay, and point at the first gap", () => {
  const { days, nights, ready } = readings(starting(13, [2, 1, 3, 0], { nights: [1, 2] }), money(320, 800), TODAY);
  assert.deepEqual(days, { filled: [true, true, true, false], firstDay: 1, done: 3, next: 4 });
  assert.deepEqual(nights, { filled: [true, true, false], firstDay: 1, done: 2, next: 3 });
  assert.equal(ready, false);
});

test("everything is ready only with a plan that is not passed", () => {
  const whole = starting(13, [1, 1], { nights: [1] });
  assert.equal(readings(whole, money(320, 800), TODAY).ready, true);
  assert.equal(readings(whole, money(800, 800), TODAY).ready, true);
  assert.equal(readings(whole, money(0, null), TODAY).ready, false);
  assert.equal(readings(whole, money(920, 800), TODAY).ready, false);
});

test("on the way only the days from today on can still miss something", () => {
  const { days, nights } = readings(starting(-2, [0, 0, 1, 0, 1], { nights: [3] }), money(0, 100), TODAY);
  assert.deepEqual(days, { filled: [true, false, true], firstDay: 3, done: 2, next: 4 });
  assert.deepEqual(nights, { filled: [true, false], firstDay: 3, done: 1, next: 4 });
  // On the last day no night is left.
  assert.equal(readings(starting(-1, [1, 1], { nights: [1] }), money(0, 100), TODAY).nights, null);
});

test("a trip of one day has no night to read", () => {
  assert.equal(readings(starting(3, [1]), money(0, 100), TODAY).nights, null);
  assert.equal(readings(starting(3, [1]), money(0, 100), TODAY).ready, true);
});

test("the next stop is the first fixed hour that has not come yet, whatever the order of the plan", () => {
  const day = trip({ days: [0] }).days[0];
  const museum = item({ order: 0, startTime: "15:30:00", place: place("Muzej") });
  const lunch = item({ order: 1, startTime: "13:00:00", place: null, title: "Ručak" });
  const bridge = item({ order: 2, startTime: "14:00:00" });
  const loose = item({ order: 3 });
  const full = { ...day, items: [museum, lunch, bridge, loose] };
  assert.equal(nextStop(full, 13 * 60 + 20), bridge);
  assert.equal(nextStop(full, 12 * 60), lunch);
  assert.equal(nextStop(full, 14 * 60), museum);
  assert.equal(nextStop(full, 16 * 60), null);
  assert.equal(nextStop({ ...day, items: [loose] }, 0), null);
  assert.equal(nextStop(undefined, 0), null);
});

test("a day shows the destination of the trip that it is closest to", () => {
  const destinations = [town("Sarajevo", 43.86, 18.41), town("Mostar", 43.34, 17.81), town("Selo", null, null)];
  const plan = trip({ days: [1, 0], destinations });
  plan.days[0].items[0].place = place("Blagaj", 43.26, 17.89);
  assert.equal(destinationOfDay(plan, 1).name, "Mostar");
  // A free day is where the one before it ended.
  assert.equal(destinationOfDay(plan, 2).name, "Mostar");
  assert.equal(destinationOfDay(trip({ days: [0], destinations }), 1).name, "Sarajevo");
  assert.equal(destinationOfDay(trip({ days: [0], destinations: [destinations[2]] }), 1).name, "Selo");
  assert.equal(destinationOfDay(trip({ days: [1], destinations: [] }), 1), null);
});

test("the tabs hold every trip that is not over, in the order of the trips page", () => {
  const budget = (tripId, startDate, dayCount, updatedAt) => ({ tripId, title: tripId, startDate, endDate: startDate && endDateFor(startDate, dayCount), dayCount, updatedAt, plannedKm: null, totalKm: 0 });
  const trips = [
    budget("old", "2026-10-01", 3, "2026-12-25T10:00:00Z"), budget("loose", null, 3, "2026-12-24T10:00:00Z"), budget("spring", "2027-04-02", 5, "2026-12-23T10:00:00Z"),
    budget("winter", "2027-01-08", 4, "2026-12-22T10:00:00Z"), budget("now", TODAY, 2, "2026-12-21T10:00:00Z"),
  ];
  const tabs = tripsAhead(trips, TODAY).map(({ tripId }) => tripId);
  assert.deepEqual(tabs, ["now", "winter", "spring", "loose"]);
  assert.deepEqual(tabs, groupTrips(trips, TODAY).filter(({ status }) => status !== "past").flatMap((group) => group.trips.map(({ tripId }) => tripId)));
});

test("the big photo is the newest saved destination that the trip does not visit yet", () => {
  const saved = (destination, placeOf = null) => ({ id: `saved-${destination?.name}`, destinationId: placeOf ? null : destination?.id, placeId: placeOf?.id ?? null, createdAt: "", place: placeOf, destination });
  const [mostar, jajce, neum, travnik] = [town("Mostar", 43.3, 17.8), town("Jajce", 44.3, 17.2), town("Neum", 42.9, 17.6, false), town("Travnik", 44.2, 17.6)];
  const hasPhoto = ({ imageUrl }) => imageUrl !== null;
  const plan = trip({ days: [1], destinations: [mostar] });
  assert.equal(savedFeature([saved(neum), saved(mostar), saved(jajce), saved(travnik)], plan, hasPhoto).destination.name, "Jajce");
  assert.equal(savedFeature([saved(neum), saved(mostar)], plan, hasPhoto).destination.name, "Mostar");
  assert.equal(savedFeature([saved(jajce)], null, hasPhoto).destination.name, "Jajce");
  // A saved place is not a saved destination, even though it knows the one it belongs to.
  assert.equal(savedFeature([saved(jajce, place("Vodopad"))], plan, hasPhoto), null);
  assert.equal(savedFeature([saved(neum)], plan, hasPhoto), null);
});

const savedTown = (one) => ({ id: `saved-${one.name}`, destinationId: one.id, placeId: null, place: null, destination: one, createdAt: "2026-12-01T10:00:00Z" });
const savedSpot = (name, near) => ({ id: `saved-${name}`, destinationId: null, placeId: `place-${name}`, place: place(name), destination: near, createdAt: "2026-12-01T10:00:00Z" });

test("the list has everything but the one with the big photo, the newest first and twelve at the start", () => {
  const mostar = town("Mostar", 43.34, 17.81);
  const feature = savedTown(mostar);
  const spots = Array.from({ length: 14 }, (_, index) => savedSpot(`p${index}`, mostar));
  const all = [spots[0], feature, savedTown(town("Jajce", 44.34, 17.27)), ...spots.slice(1)];
  const first = savedLists(all, feature, false);
  assert.deepEqual([first.towns.map(({ destination }) => destination.name), first.places.length, first.hidden], [["Jajce"], 11, 3]);
  assert.equal(first.places[0].place.name, "p0");
  assert.deepEqual([savedLists(all, feature, true).places.length, savedLists(all, feature, true).hidden], [14, 0]);
  assert.equal(savedLists(all, null, true).towns.length, 2);
  // Its target was deleted a moment ago.
  assert.deepEqual(savedLists([{ ...feature, destination: null }], null, false), { towns: [], places: [], hidden: 0 });
});

test("three saved places at most are named beside the big photo, and only its own", () => {
  const [mostar, jajce] = [town("Mostar", 43.34, 17.81), town("Jajce", 44.34, 17.27)];
  const all = [savedTown(mostar), savedSpot("Vodopad", jajce), ...["a", "b", "c", "d"].map((name) => savedSpot(name, mostar))];
  assert.deepEqual(savedCloseBy(all, savedTown(mostar)), ["a", "b", "c"]);
});

test("numbers and nouns agree in both languages", () => {
  const { bs, en } = { bs: text.bs.dashboard, en: text.en.dashboard };
  assert.deepEqual([1, 3, 7, 21].map(bs.totals.trips), ["putovanje", "putovanja", "putovanja", "putovanje"]);
  assert.deepEqual([1, 3, 7, 21].map(bs.totals.saved), ["sačuvano mjesto", "sačuvana mjesta", "sačuvanih mjesta", "sačuvano mjesto"]);
  assert.deepEqual([1, 2].map(en.totals.saved), ["saved place", "saved places"]);
  assert.deepEqual([1, 2, 5].map((count) => bs.readings.days(count, false)), ["dan sa planom", "dana sa planom", "dana sa planom"]);
  assert.deepEqual([1, 2, 5].map((count) => bs.readings.days(count, true)), ["preostali dan sa planom", "preostala dana sa planom", "preostalih dana sa planom"]);
  assert.deepEqual([1, 2, 5].map((count) => bs.readings.nights(count, false)), ["noć sa smještajem", "noći sa smještajem", "noći sa smještajem"]);
  assert.deepEqual([1, 2, 5].map((count) => en.readings.nights(count, true)), ["remaining night with a stay", "remaining nights with a stay", "remaining nights with a stay"]);
  assert.deepEqual([formatDayOfMonth("2027-01-08", "bs"), formatDayOfMonth("2027-01-08", "en")], [{ day: "8.", month: "jan" }, { day: "8", month: "Jan" }]);
  assert.equal(formatLongDay("2027-01-08", "bs"), "petak, 8. januar");
  assert.equal(formatLongDay("2027-01-08", "en"), "Friday, January 8");
});

test("a stop is over when its own time has passed or a later one has begun, and never on a guess", () => {
  const stop = (time, minutes = 60) => ({ time, minutes });
  const day = [stop("09:00"), stop(null), stop("13:00", 75), stop(null)];
  assert.equal(stopsOver(day, 8 * 60), 0);
  assert.equal(stopsOver(day, 9 * 60 + 30), 0, "still there");
  assert.equal(stopsOver(day, 10 * 60), 1);
  assert.equal(stopsOver(day, 13 * 60 + 5), 2);
  assert.equal(stopsOver(day, 22 * 60), 3, "nobody knows when the last one ends");
  assert.equal(stopsOver([stop(null), stop(null)], 22 * 60), 0);
  assert.equal(stopsOver([], 600), 0);
});

test("a trip that is only being chosen is a bridge of free days", () => {
  const days = plannedDays({ start: "2026-12-30", end: "2027-01-02" });
  assert.deepEqual(days.map(({ dayNumber, date }) => [dayNumber, date]), [[1, "2026-12-30"], [2, "2026-12-31"], [3, "2027-01-01"], [4, "2027-01-02"]]);
  assert.ok(days.every(({ itemCount, stay, past }) => itemCount === 0 && stay === null && !past));
  assert.deepEqual(plannedDays({ start: "2027-01-08", end: null }).map(({ date }) => date), ["2027-01-08"]);
  assert.deepEqual(plannedDays({ dayCount: 2 }).map(({ date }) => date), [null, null]);
  // Before anything is chosen the bed is not empty either.
  assert.equal(plannedDays(null).length, 3);
});
