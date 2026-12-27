import assert from "node:assert/strict";
import test from "node:test";
import { suggestionsFor } from "./itinerary.ts";

const MOSTAR = { id: "mostar", latitude: 43.3438, longitude: 17.8078 };
const place = (id, latitude, longitude) => ({ id, name: id, category: "attraction", latitude, longitude });
const KRAVICA = place("kravica", 43.156, 17.608);
const BLAGAJ = place("blagaj", 43.2572, 17.9036);
const POCITELJ = place("pocitelj", 43.1342, 17.7311);
const RADIMLJA = place("radimlja", 43.0925, 17.9242);
const SARAJEVO = place("sarajevo", 43.8598, 18.4313);
const savePlace = (one) => ({ id: `saved-${one.id}`, placeId: one.id, destinationId: null, place: one, destination: null, createdAt: "2026-12-01T10:00:00Z" });
const saveTown = (id) => ({ id: `saved-${id}`, placeId: null, destinationId: id, place: null, destination: { ...MOSTAR, id }, createdAt: "2026-12-01T10:00:00Z" });
const trip = (days, destinations = [MOSTAR]) => ({
  destinations,
  days: days.map((places, index) => ({
    id: `d${index}`, dayNumber: index + 1, date: null, accommodation: null,
    items: places.map((one, order) => ({ id: `${index}-${order}`, order, title: null, startTime: null, durationMinutes: null, travelMode: null, notes: null, place: one })),
  })),
});
const names = (list) => list.map(({ place: { id } }) => id);

test("at most three saved places, the nearest first", () => {
  const found = suggestionsFor(trip([[]]), 1, [RADIMLJA, KRAVICA, BLAGAJ, POCITELJ].map(savePlace));
  assert.deepEqual(names(found), ["blagaj", "pocitelj", "kravica"]);
  assert.ok(found[0].distanceKm > 11 && found[0].distanceKm < 14);
  assert.equal(found[0].savedId, "saved-blagaj");
});

test("nothing further than sixty kilometres, and no destinations", () => {
  assert.deepEqual(names(suggestionsFor(trip([[]]), 1, [savePlace(SARAJEVO), saveTown("jajce"), savePlace(BLAGAJ)])), ["blagaj"]);
});

test("what is already planned on any day is not offered again", () => {
  assert.deepEqual(names(suggestionsFor(trip([[BLAGAJ], []]), 2, [BLAGAJ, KRAVICA].map(savePlace))), ["kravica"]);
});

test("a free day is where the day before it ended", () => {
  const [nearest] = suggestionsFor(trip([[SARAJEVO], []]), 2, [savePlace(place("bascarsija", 43.86, 18.43)), savePlace(BLAGAJ)]);
  assert.equal(nearest.place.id, "bascarsija");
});

test("a day that is nowhere yet has nothing near it", () => {
  assert.deepEqual(suggestionsFor(trip([[]], []), 1, [savePlace(BLAGAJ)]), []);
  assert.deepEqual(suggestionsFor(trip([[]]), 9, []), []);
});
