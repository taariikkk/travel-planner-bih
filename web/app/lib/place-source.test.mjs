import assert from "node:assert/strict";
import test from "node:test";
import { fetchDestinationPlaces, fetchSavedPlaces, fetchStays, rememberPlaces, rememberStays } from "../trips/[id]/place-source.ts";

const bridge = { id: "bridge", name: "Stari most", category: "historic", latitude: 43.337, longitude: 17.815 };

/** Answers the requests in turn and remembers them. */
function fetcher(...answers) {
  const requests = [];
  return {
    requests,
    fetch(path, init = {}) {
      requests.push(`${init.method ?? "GET"} ${path}`);
      const answer = answers.shift();
      if (answer instanceof Error) return Promise.reject(answer);
      return Promise.resolve(new Response(JSON.stringify(answer.body ?? null), { status: answer.status ?? 200 }));
    },
  };
}

test("places come straight from the database when it has them", async () => {
  const source = fetcher({ body: [bridge] });
  assert.deepEqual(await fetchDestinationPlaces("mostar", source.fetch), [bridge]);
  assert.deepEqual(source.requests, ["GET /api/destinations/mostar/map-places"]);
});

test("a destination without places is imported first", async () => {
  const source = fetcher({ body: [] }, { body: { status: "refreshed", retryAt: null } }, { body: [bridge] });
  assert.deepEqual(await fetchDestinationPlaces("novo mjesto", source.fetch), [bridge]);
  assert.deepEqual(source.requests, [
    "GET /api/destinations/novo%20mjesto/map-places", "POST /api/destinations/novo%20mjesto/places/refresh", "GET /api/destinations/novo%20mjesto/map-places",
  ]);
});

test("an import that brings nothing new, is refused or fails leaves the list empty", async () => {
  for (const answer of [{ body: { status: "cached", retryAt: null } }, { status: 429 }, new TypeError("Failed to fetch")]) {
    const source = fetcher({ body: [] }, answer);
    assert.deepEqual(await fetchDestinationPlaces("mostar", source.fetch), []);
    assert.equal(source.requests.length, 2);
  }
});

test("places that cannot be loaded are an error, not an empty list", async () => {
  await assert.rejects(fetchDestinationPlaces("mostar", fetcher({ status: 500 }).fetch));
  await assert.rejects(fetchDestinationPlaces("mostar", fetcher(new TypeError("Failed to fetch")).fetch));
});

test("saved places leave out saved destinations", async () => {
  const source = fetcher({ body: [{ id: "1", destinationId: "d", placeId: null, place: null }, { id: "2", destinationId: null, placeId: "bridge", place: bridge }] });
  assert.deepEqual(await fetchSavedPlaces(source.fetch), [bridge]);
  assert.deepEqual(source.requests, ["GET /api/saved-places"]);
  await assert.rejects(fetchSavedPlaces(fetcher({ status: 500 }).fetch));
});

test("a destination is asked for once, also while the first answer is on its way", async () => {
  const asked = [];
  const load = rememberPlaces(async (slug) => { asked.push(slug); return [bridge]; });
  const [first, second] = await Promise.all([load("mostar"), load("mostar")]);
  await load("jajce");
  assert.deepEqual([first, second, await load("mostar")], [[bridge], [bridge], [bridge]]);
  assert.deepEqual(asked, ["mostar", "jajce"]);
});

test("a failed or empty answer is not remembered", async () => {
  const answers = [() => Promise.reject(new Error("offline")), async () => [], async () => [bridge]];
  const load = rememberPlaces(() => answers.shift()());
  await assert.rejects(load("mostar"));
  assert.deepEqual(await load("mostar"), []);
  assert.deepEqual(await load("mostar"), [bridge]);
});

test("the stays of a destination come from the database, and none is an answer too", async () => {
  const source = fetcher({ body: [{ id: "hotel" }] }, { body: [] });

  assert.deepEqual(await fetchStays("a b", source.fetch), [{ id: "hotel" }]);
  assert.deepEqual(await fetchStays("mostar", source.fetch), []);
  assert.deepEqual(source.requests, ["GET /api/accommodations?destinationId=a%20b", "GET /api/accommodations?destinationId=mostar"]);
  await assert.rejects(fetchStays("mostar", fetcher({ status: 429 }).fetch));
});

test("a destination without stays is asked for once, and a failure again", async () => {
  const answers = [() => Promise.reject(new Error("offline")), async () => []];
  const load = rememberStays(() => answers.shift()());

  await assert.rejects(load("mostar"));
  assert.deepEqual([await load("mostar"), await load("mostar")], [[], []]);
});
