import assert from "node:assert/strict";
import test from "node:test";
import { bridgeDays } from "./dashboard.ts";
import { destinationOfDay, itemName } from "./itinerary.ts";
import { isShareToken, openSharedTrip, sharedTripView, shareUrl } from "./shared-trip.ts";

const TOKEN = "V3nQx8rT0kLm2ZbYh5sWcA";
const shared = () => ({
  title: "Zimski vikend", startDate: "2027-01-08", endDate: "2027-01-10", dayCount: 3, travelers: 2,
  destinations: [
    { slug: "mostar", name: "Mostar", latitude: 43.337, longitude: 17.815, imageUrl: null, imageAttribution: null },
    { slug: "jajce", name: "Jajce", latitude: 44.34, longitude: 17.27, imageUrl: null, imageAttribution: null },
  ],
  days: [
    {
      dayNumber: 1, date: "2027-01-08", accommodation: { name: "Kuća kod mosta", type: "apartment", latitude: 43.34, longitude: 17.81 },
      items: [
        { title: null, startTime: "10:30:00", durationMinutes: 45, place: { name: "Stari most", category: "historic", latitude: 43.3373, longitude: 17.815 } },
        { title: "Ručak", startTime: null, durationMinutes: null, place: null },
      ],
    },
    { dayNumber: 2, date: "2027-01-09", accommodation: null, items: [{ title: null, startTime: null, durationMinutes: null, place: { name: "Pliva", category: "waterfall", latitude: 44.34, longitude: 17.26 } }] },
    { dayNumber: 3, date: "2027-01-10", accommodation: null, items: [] },
  ],
});

test("a shared trip is read by the same rules as one's own", () => {
  const trip = sharedTripView(shared());
  assert.equal(destinationOfDay(trip, 1).name, "Mostar");
  assert.equal(destinationOfDay(trip, 2).name, "Jajce");
  assert.deepEqual(trip.days[0].items.map(itemName), ["Stari most", "Ručak"]);
  assert.deepEqual(bridgeDays(trip, null).map(({ itemCount, stay }) => [itemCount, stay]), [[2, "Kuća kod mosta"], [1, null], [0, null]]);
});

test("the stops keep the order of the answer, and every one has a key of its own", () => {
  const { days } = sharedTripView(shared());
  assert.deepEqual(days[0].items.map(({ order }) => order), [0, 1]);
  const ids = days.flatMap(({ id, items }) => [id, ...items.map((item) => item.id)]);
  assert.equal(new Set(ids).size, ids.length);
});

test("a day of a shared trip is never shown as over, because nobody travels on this page", () => {
  assert.ok(bridgeDays(sharedTripView(shared()), null).every(({ past }) => !past));
});

test("the link leads to the page of the token", () => {
  assert.equal(shareUrl("https://putovanja.example", TOKEN), `https://putovanja.example/share/${TOKEN}`);
});

test("a token is 22 characters of base64url", () => {
  assert.equal(isShareToken(TOKEN), true);
  for (const wrong of ["", "..", TOKEN.slice(1), `${TOKEN}A`, `${TOKEN.slice(1)}/`, `${TOKEN.slice(1)}%`, `${TOKEN}\n`]) assert.equal(isShareToken(wrong), false, JSON.stringify(wrong));
});

const answering = (status, body = null) => {
  const asked = [];
  return { asked, get: async (path) => { asked.push(path); return new Response(status === 204 ? null : JSON.stringify(body), { status }); } };
};

test("opening a link answers with the trip, or says why there is none", async () => {
  const found = answering(200, shared());
  const opened = await openSharedTrip(TOKEN, found.get);
  assert.equal(opened.kind, "open");
  assert.equal(opened.trip.title, "Zimski vikend");
  assert.deepEqual(found.asked, [`/api/shared/${TOKEN}`]);
  assert.deepEqual(await openSharedTrip(TOKEN, answering(404, { message: "x" }).get), { kind: "gone" });
  assert.deepEqual(await openSharedTrip(TOKEN, answering(429).get), { kind: "busy" });
  assert.deepEqual(await openSharedTrip(TOKEN, answering(500).get), { kind: "error" });
  assert.deepEqual(await openSharedTrip(TOKEN, async () => { throw new TypeError("offline"); }), { kind: "error" });
});

test("what cannot be a token never reaches the server", async () => {
  const server = answering(200, shared());
  assert.deepEqual(await openSharedTrip("..", server.get), { kind: "gone" });
  assert.deepEqual(server.asked, []);
});

test("an abandoned opening is for the caller to ignore", async () => {
  await assert.rejects(openSharedTrip(TOKEN, async () => { throw new DOMException("aborted", "AbortError"); }), { name: "AbortError" });
});
