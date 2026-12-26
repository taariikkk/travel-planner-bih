import assert from "node:assert/strict";
import test from "node:test";
import { daySchedule } from "./day-schedule.ts";
import {
  boundsOf, createPinLayout, focusPoints, groupPins, mapFrame, mapLayout, mapPadding, mapStops, nameSides, nextInGroup, routeFeatures, routeState, stepsFrom,
} from "./trip-map.ts";

/** Answers a media query the way a browser window of this size would. */
const windowOf = (width, height) => (query) => query.split(" and ").every((part) => {
  const [, feature, value] = part.match(/^\((min-width|min-height|max-height|orientation): (\w+)\)$/);
  if (feature === "orientation") return value === (width > height ? "landscape" : "portrait");
  const size = feature.endsWith("width") ? width : height;
  return feature.startsWith("min") ? size >= parseInt(value, 10) : size <= parseInt(value, 10);
});

for (const [width, height, expected] of [
  [1280, 800, "side"], [960, 430, "side"], [959, 700, "dock"], [768, 1024, "dock"], [600, 699, "full"],
  [800, 600, "full"], [390, 844, "full"], [844, 390, "low"], [500, 400, "low"],
]) {
  test(`${width} by ${height} has the ${expected} map`, () => {
    assert.equal(mapLayout(windowOf(width, height)), expected);
  });
}

/** Places stand on one line, `km` apart from its start. */
const place = (id, km) => ({ id, name: id, category: "historic", latitude: km, longitude: 0 });
const kmBetween = (from, to) => Math.abs(to.latitude - from.latitude);
const item = (id, km, overrides = {}) => ({ id, order: 0, title: null, startTime: null, durationMinutes: 30, travelMode: null, notes: null, place: place(`place-${id}`, km), ...overrides });
const free = (id) => item(id, 0, { place: null, title: id });

const answer = (overrides = {}) => ({
  fromId: "", toId: "", requestedMode: null, travelMode: "walk", available: true,
  distanceMeters: 450, durationSeconds: 600, gapMeters: null, geometry: [[0, 0], [0.5, 0.5], [0, 1]], ...overrides,
});

const hotel = (id, km) => ({ id, name: `Hotel ${id}`, type: "hotel", latitude: km, longitude: 0 });

/** The schedule of day 2 and its stops as the map gets them. */
function day(items, legOf = () => answer(), nights = { from: null, to: null }) {
  return { schedule: daySchedule(items, legOf, { minutesOf: () => 30, kmBetween }, nights), stops: mapStops({ dayNumber: 2, items }, nights) };
}

const pin = (number, x, y = 0, overrides = {}) => ({ id: `s${number}`, number, name: `Stop ${number}`, latitude: 43 + number / 100, longitude: 18, x, y, ...overrides });

test("stops too close to tell apart share a pin that names them all", () => {
  const groups = groupPins([pin(1, 100), pin(2, 300), pin(3, 120), pin(4, 90, 20)]);

  assert.deepEqual(groups.map((group) => [group.label, group.ids, group.x, group.y]), [["1, 3, 4", ["s1", "s3", "s4"], 100, 0], ["2", ["s2"], 300, 0]]);
});

test("stops as far apart as a pin is wide keep their own", () => {
  assert.deepEqual(groupPins([pin(1, 0), pin(2, 34)]).map((group) => group.label), ["1", "2"]);
  assert.deepEqual(groupPins([pin(1, 0), pin(2, 33)]).map((group) => group.label), ["1, 2"]);
});

test("a crowded pin names three stops and counts the rest", () => {
  assert.deepEqual(groupPins([1, 2, 3, 4, 5].map((number) => pin(number, number))).map((group) => group.label), ["1, 2, 3 +2"]);
});

test("the same place twice is told apart from places that are only close", () => {
  const twice = groupPins([pin(1, 10, 0, { latitude: 43, longitude: 18 }), pin(4, 10, 0, { latitude: 43, longitude: 18 })])[0];
  const close = groupPins([pin(1, 10), pin(4, 12)])[0];

  assert.deepEqual([twice.samePlace, close.samePlace, groupPins([pin(1, 0)])[0].samePlace], [true, false, false]);
});

test("pressing a shared pin goes through all of its stops and starts again", () => {
  const [group] = groupPins([pin(1, 0), pin(3, 1), pin(4, 2)]);

  assert.equal(nextInGroup(group, null), "s1");
  assert.equal(nextInGroup(group, "s1"), "s3");
  assert.equal(nextInGroup(group, "s4"), "s1");
  // A stop that stands elsewhere starts the group from its first one.
  assert.equal(nextInGroup(group, "s2"), "s1");
});

test("the camera takes in the stop and only those neighbours that are near", () => {
  const { stops } = day([item("a", 0), item("b", 2), item("c", 4.6), item("d", 5)]);
  const names = (focusId) => focusPoints(stops, focusId, kmBetween).map((stop) => stop.id).sort();

  assert.deepEqual(names("b"), ["a", "b"]);
  assert.deepEqual(names("c"), ["c", "d"]);
  assert.deepEqual(names(null), ["a", "b", "c", "d"]);
  assert.deepEqual(names("gone"), ["a", "b", "c", "d"]);
});

test("the day comes before its first stop, and nothing comes after the last", () => {
  const { stops } = day([item("a", 0), item("b", 1)]);

  assert.deepEqual(stepsFrom(stops, null), { back: undefined, next: "a" });
  assert.deepEqual(stepsFrom(stops, "a"), { back: null, next: "b" });
  assert.deepEqual(stepsFrom(stops, "b"), { back: "a", next: undefined });
  assert.deepEqual(stepsFrom([], null), { back: undefined, next: undefined });
});

test("the way of a day is known, on its way, or partly a straight line", () => {
  const state = (items, legOf) => routeState(day(items, legOf).schedule);
  const three = [item("a", 0), item("b", 1), item("c", 2)];
  const firstIs = (first, rest) => (key) => (key.startsWith("place-a>") ? first : rest);

  assert.equal(state([], undefined), "empty");
  assert.equal(state([free("lunch")]), "empty");
  assert.equal(state([item("a", 0)]), "single");
  assert.equal(state(three), "known");
  assert.equal(state(three, firstIs("pending", answer())), "pending");
  assert.equal(state(three, firstIs("idle", "down")), "pending");
  assert.equal(state(three, firstIs("down", answer())), "partly");
  assert.equal(state(three, () => "down"), "straight");
});

test("staying at the same place is not a way", () => {
  const again = { ...item("a", 0), id: "a2" };

  assert.equal(routeState(day([item("a", 0), again], () => "down").schedule), "single");
  assert.equal(routeState(day([item("a", 0), again, item("b", 1)], () => "down").schedule), "straight");
});

const lines = (items, legOf = () => answer(), nights = undefined) => {
  const { schedule, stops } = day(items, legOf, nights);
  const known = (key) => {
    const leg = legOf(key);
    return typeof leg === "string" ? undefined : leg;
  };
  return routeFeatures(stops, schedule, known).features.map((feature) => [feature.properties.id, feature.properties.kind, feature.geometry.coordinates]);
};

test("a known way is drawn as the server has it, and an unknown one from place to place", () => {
  const items = [item("a", 0), item("b", 1), item("c", 2), item("d", 3)];
  const route = (key) => (key.startsWith("place-b>") ? answer({ travelMode: "drive", geometry: [[0, 1], [0.2, 1.5], [0, 2]] }) : key.startsWith("place-c>") ? "down" : answer());

  assert.deepEqual(lines(items, route), [
    ["b", "walk", [[0, 0], [0.5, 0.5], [0, 1]]],
    ["c", "drive", [[0, 1], [0.2, 1.5], [0, 2]]],
    ["d", "straight", [[0, 2], [0, 3]]],
  ]);
});

test("a way that is still asked for is drawn as one that is not known", () => {
  assert.deepEqual(lines([item("a", 0), item("b", 1)], () => "pending"), [["b", "straight", [[0, 0], [0, 1]]]]);
});

test("where the road stops short, a straight line goes on to the place", () => {
  const short = answer({ gapMeters: 412, geometry: [[0, 0], [0, 0.6]] });

  assert.deepEqual(lines([item("a", 0), item("b", 1)], () => short), [
    ["b", "walk", [[0, 0], [0, 0.6]]],
    ["b", "straight", [[0, 0.6], [0, 1]]],
  ]);
});

test("the road can also start away from the place, which the server does not tell", () => {
  const away = answer({ gapMeters: null, geometry: [[0, 0.4], [0, 1]] });

  assert.deepEqual(lines([item("a", 0), item("b", 1)], () => away).slice(1), [["b", "straight", [[0, 0], [0, 0.4]]]]);
});

test("a step from the road to the place is hidden by the pin and not drawn", () => {
  // 0.0004 of a degree is about 45 metres.
  const beside = answer({ geometry: [[0, 0.0004], [0, 0.9996]] });

  assert.deepEqual(lines([item("a", 0), item("b", 1)], () => beside).map(([, kind]) => kind), ["walk"]);
});

test("a route without a line is drawn as one that is not known", () => {
  assert.deepEqual(lines([item("a", 0), item("b", 1)], () => answer({ geometry: [] })), [["b", "straight", [[0, 0], [0, 1]]]]);
});

test("a free item between two places does not break the line, and the same place twice has none", () => {
  const again = { ...item("a", 0), id: "a2" };

  assert.deepEqual(lines([item("a", 0), free("lunch"), item("b", 1)]).map(([id, kind]) => [id, kind]), [["b", "walk"]]);
  assert.deepEqual(lines([item("a", 0), again]), []);
});

test("one place is shown with half a kilometre around it", () => {
  const [[west, south], [east, north]] = boundsOf([{ latitude: 43.34, longitude: 17.81 }]);

  assert.ok(Math.abs((north - south) * 111.32 - 0.5) < 0.01);
  assert.ok(Math.abs((east - west) * 111.32 * Math.cos((43.34 * Math.PI) / 180) - 0.5) < 0.01);
  assert.ok(Math.abs((south + north) / 2 - 43.34) < 1e-9 && Math.abs((west + east) / 2 - 17.81) < 1e-9);
});

test("places far apart are framed by the outermost of them", () => {
  assert.deepEqual(boundsOf([{ latitude: 43, longitude: 17 }, { latitude: 44, longitude: 18.5 }, { latitude: 43.5, longitude: 16 }]), [[16, 43], [18.5, 44]]);
});

test("a chosen stop is framed with its near neighbours, and the stops of one pin close enough to part", () => {
  const stops = [["a", 0], ["b", 0.0002], ["c", 0.5], ["d", 40]].map(([id, latitude], index) => ({ id, number: index + 1, name: id, latitude, longitude: 0 }));
  const frame = (focus) => mapFrame(stops, focus, [], kmBetween);

  assert.deepEqual(frame(null), { bounds: boundsOf(stops), maxZoom: 16 });
  assert.deepEqual(frame({ id: "b", group: null }), { bounds: boundsOf(stops.slice(0, 3)), maxZoom: 16 });
  assert.deepEqual(frame({ id: "a", group: ["a", "b"] }), { bounds: boundsOf(stops.slice(0, 2), 0.15), maxZoom: 17 });
  // The other one has left the day since.
  assert.deepEqual(frame({ id: "c", group: ["c", "gone"] }), frame({ id: "c", group: null }));
});

test("a day without places shows where the trip goes, from further away", () => {
  const mostar = { latitude: 43.34, longitude: 17.81 };
  const { bounds: [[west, south], [east, north]], maxZoom } = mapFrame([], null, [mostar], kmBetween);

  assert.ok((north - south) * 111 > 7 && maxZoom < 14);
  assert.ok(Math.abs((north + south) / 2 - mostar.latitude) < 1e-9 && Math.abs((west + east) / 2 - mostar.longitude) < 1e-9);
});

test("a name on the outline stands to the right of its dot, or to the left where the outline ends", () => {
  assert.deepEqual(nameSides([{ x: 400, y: 200, name: "Jajce" }, { x: 930, y: 500, name: "Višegrad" }], 1000), ["right", "left"]);
});

test("names of neighbouring towns do not lie over each other or over a dot, and one without room is left out", () => {
  const [mostar, blagaj, pocitelj] = [{ x: 536, y: 690, name: "Mostar" }, { x: 557, y: 721, name: "Blagaj" }, { x: 517, y: 765, name: "Počitelj" }];
  assert.deepEqual(nameSides([mostar, blagaj, pocitelj], 1000), ["right", "left", "right"]);

  const crowd = [mostar, { x: 540, y: 696, name: "Buna" }, { x: 538, y: 684, name: "Vrapčići" }];
  assert.deepEqual(nameSides(crowd, 1000), ["right", "left", null]);
});

test("the controls leave room for the day, also on a small map", () => {
  assert.deepEqual(mapPadding("side", 620, 700), { top: 76, right: 60, bottom: 190, left: 60 });

  const small = mapPadding("full", 300, 300);
  assert.ok(300 - small.top - small.bottom >= 80 && 300 - small.left - small.right >= 80);
  assert.ok(small.bottom > small.top, "the card below still takes more than the bar above");

  const tiny = mapPadding("dock", 60, 60);
  assert.deepEqual([tiny.top, tiny.left], [0, 0]);
});

/** A map 400 pixels wide on which a degree is `scale` pixels, and that tells when it moved. */
function movingMap(scale) {
  const listeners = new Set();
  const map = {
    scale,
    listeners,
    project: ([longitude, latitude]) => ({ x: longitude * map.scale, y: latitude * map.scale }),
    on(type, listener) { assert.equal(type, "move"); listeners.add(listener); },
    off(type, listener) { assert.equal(type, "move"); listeners.delete(listener); },
    getContainer: () => ({ clientWidth: 400 }),
    moveTo(next) {
      map.scale = next;
      for (const listener of [...listeners]) listener();
    },
  };
  return map;
}
const pinElement = () => ({ style: { transform: "", setProperty(name, value) { this[name] = value; } } });
const onLine = (...longitudes) => longitudes.map((longitude, index) => ({ id: `s${index + 1}`, number: index + 1, name: `Stop ${index + 1}`, latitude: 1, longitude }));

test("pins follow the map without a render, and render only when they join or part", () => {
  const map = movingMap(100);
  const pins = createPinLayout(map, onLine(1, 2));
  const [first, second] = [pinElement(), pinElement()];
  let renders = 0;
  pins.attach("s1", first);
  pins.attach("s2", second);
  const leave = pins.subscribe(() => { renders += 1; });
  assert.deepEqual([first.style.transform, second.style.transform], ["translate(100px, 100px)", "translate(200px, 100px)"]);

  map.moveTo(50);
  assert.deepEqual([first.style.transform, second.style.transform, renders], ["translate(50px, 50px)", "translate(100px, 50px)", 0]);

  map.moveTo(20);
  assert.deepEqual([renders, pins.getGroups().map((group) => group.label)], [1, ["1, 2"]]);
  map.moveTo(19);
  assert.equal(renders, 1);

  map.moveTo(100);
  assert.deepEqual([renders, pins.getGroups().map((group) => group.label)], [2, ["1", "2"]]);

  leave();
  assert.equal(map.listeners.size, 0);
});

test("a pin that appears later stands where the map is by then", () => {
  const map = movingMap(100);
  const pins = createPinLayout(map, onLine(1));
  pins.subscribe(() => {});
  map.moveTo(70);
  const late = pinElement();
  pins.attach("s1", late);

  assert.equal(late.style.transform, "translate(70px, 70px)");
});

test("a map that moved before anyone listened is caught up with", () => {
  const map = movingMap(100);
  const pins = createPinLayout(map, onLine(1, 2));
  map.scale = 10;
  let renders = 0;
  pins.subscribe(() => { renders += 1; });

  assert.deepEqual([renders, pins.getGroups().length], [1, 1]);
});

test("a name at the edge of the map moves inside, and one in the middle stays over its pin", () => {
  const map = movingMap(100);
  const pins = createPinLayout(map, onLine(0.1, 2, 3.9));
  const elements = ["s1", "s2", "s3"].map((id) => {
    const element = pinElement();
    pins.attach(id, element);
    return element;
  });

  assert.deepEqual(elements.map((element) => element.style["--shift"]), ["108px", "0px", "-108px"]);
});

/* ---------- The hotels at both ends of the day ---------- */

const [inn, lodge] = [hotel("inn", 0), hotel("lodge", 9)];
const ends = (from, to) => ({ from, to });
const bed = (end, x, overrides = {}) => ({ id: `stay-${end}-2`, number: null, name: "Hotel", latitude: 43, longitude: 18, x, y: 0, ...overrides });

test("the hotels stand before and after the numbered places, without a number", () => {
  const { stops } = day([item("a", 1), free("lunch"), item("b", 2)], undefined, ends(inn, lodge));

  assert.deepEqual(stops.map(({ id, number, name, latitude }) => [id, number, name, latitude]), [
    ["stay-from-2", null, "Hotel inn", 0], ["a", 1, "place-a", 1], ["b", 2, "place-b", 2], ["stay-to-2", null, "Hotel lodge", 9],
  ]);
});

test("a day that goes nowhere shows only where the night is spent", () => {
  const ids = (items, nights) => day(items, undefined, nights).stops.map((stop) => stop.id);

  assert.deepEqual(ids([free("rest")], ends(inn, inn)), ["stay-to-2"]);
  assert.deepEqual(ids([], ends(inn, null)), []);
  assert.deepEqual(ids([], ends(inn, lodge)), ["stay-from-2", "stay-to-2"]);
  assert.deepEqual(ids([item("a", 1)], ends(null, null)), ["a"]);
});

test("the same hotel at both ends is one pin with a bed", () => {
  const [both, first] = groupPins([bed("from", 0), pin(1, 100), bed("to", 0)]);

  assert.deepEqual([both.ids, both.label, both.bed, both.samePlace], [["stay-from-2", "stay-to-2"], "", true, true]);
  assert.deepEqual([first.label, first.bed], ["1", false]);
});

test("a hotel close to places shares their pin and takes no number in it", () => {
  const [near] = groupPins([bed("from", 0), pin(1, 5), pin(2, 6), pin(3, 7), pin(4, 8), bed("to", 0)]);

  assert.deepEqual([near.label, near.bed, near.samePlace], ["1, 2, 3 +1", true, false]);
});

test("the way from the hotel leads to the first place, and the way back to the pin of the night", () => {
  const route = (key) => (key.endsWith("lodge:auto") ? answer({ travelMode: "drive", geometry: [[0, 2], [0.3, 5], [0, 9]] }) : answer({ geometry: [[0, 0], [0, 1]] }));

  assert.deepEqual(lines([item("a", 1), free("lunch")], (key) => (key.startsWith("place-a>") ? "down" : route(key)), ends(inn, lodge)), [
    ["a", "walk", [[0, 0], [0, 1]]],
    ["stay-to-2", "straight", [[0, 1], [0, 9]]],
  ]);
  assert.deepEqual(lines([item("b", 2)], route, ends(null, lodge)), [["stay-to-2", "drive", [[0, 2], [0.3, 5], [0, 9]]]]);
});

test("a day between two hotels has its way too, and a day at one of them has none", () => {
  assert.deepEqual(lines([], () => "down", ends(inn, lodge)), [["stay-to-2", "straight", [[0, 0], [0, 9]]]]);
  assert.deepEqual(lines([], undefined, ends(inn, inn)), []);

  const state = (items, nights, legOf) => routeState(day(items, legOf, nights).schedule);
  assert.deepEqual(
    [state([], ends(inn, lodge)), state([], ends(inn, lodge), () => "pending"), state([], ends(inn, inn)), state([item("a", 1)], ends(null, inn)), state([item("a", 1)], ends(null, null))],
    ["known", "pending", "empty", "known", "single"],
  );
});

test("the card starts at the hotel, ends at the hotel, and the camera takes both in", () => {
  const { stops } = day([item("a", 1), item("b", 2)], undefined, ends(inn, lodge));

  assert.deepEqual(stepsFrom(stops, null), { back: undefined, next: "stay-from-2" });
  assert.deepEqual(stepsFrom(stops, "b"), { back: "a", next: "stay-to-2" });
  assert.deepEqual(stepsFrom(stops, "stay-to-2"), { back: "b", next: undefined });
  assert.deepEqual(mapFrame(stops, null, [], kmBetween).bounds.map(([, latitude]) => latitude), [0, 9]);
});
