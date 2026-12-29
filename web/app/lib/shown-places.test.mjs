import assert from "node:assert/strict";
import test from "node:test";
import { nextLayers, nextRows, withoutCovered, withoutRow } from "./shown-places.ts";

const place = (id, name = id) => ({ id, name });
const short = (rows) => rows.map((row) => `${row.place.id}${row.leaving ? "-" : ""}`);

test("the places of the answer stand in its order", () => {
  assert.deepEqual(short(nextRows([], [place("a"), place("b")])), ["a", "b"]);
});

test("a place that is no longer in the answer stays until it has left", () => {
  const before = nextRows([], [place("a"), place("b"), place("c")]);
  const after = nextRows(before, [place("d"), place("b")]);
  assert.deepEqual(short(after), ["d", "b", "a-", "c-"]);
  assert.deepEqual(short(withoutRow(after, "a")), ["d", "b", "c-"]);
});

test("a place that comes back while it is leaving stays, and is not taken away afterwards", () => {
  const leaving = nextRows(nextRows([], [place("a")]), []);
  assert.deepEqual(short(leaving), ["a-"]);
  const back = nextRows(leaving, [place("a", "A")]);
  assert.deepEqual(back, [{ place: place("a", "A"), leaving: false }]);
  assert.equal(withoutRow(back, "a"), back);
});

test("a new open place lays its photo over the one before", () => {
  const one = nextLayers([], place("a"));
  assert.equal(one.length, 1);
  assert.equal(nextLayers(one, place("a", "A")).length, 1);
  assert.equal(nextLayers(one, place("a", "A"))[0].place.name, "A");
  assert.equal(nextLayers(one, place("a", "A"))[0].key, one[0].key);
  const two = nextLayers(one, place("b"));
  assert.deepEqual(two.map((layer) => layer.place.id), ["a", "b"]);
  // Back to the first place before the second photo has covered it: it comes in once more, as a photo of its own.
  const three = nextLayers(two, place("a"));
  assert.deepEqual(three.map((layer) => layer.place.id), ["a", "b", "a"]);
  assert.equal(new Set(three.map((layer) => layer.key)).size, 3);
});

test("a photo that covers everything lets go of those under it", () => {
  const layers = nextLayers(nextLayers(nextLayers([], place("a")), place("b")), place("c"));
  assert.deepEqual(withoutCovered(layers, layers[1].key).map((layer) => layer.place.id), ["b", "c"]);
  assert.deepEqual(withoutCovered(layers, layers[2].key).map((layer) => layer.place.id), ["c"]);
  assert.equal(withoutCovered(layers, layers[0].key), layers);
  assert.equal(withoutCovered(layers, 99), layers);
});

test("nothing is open: the last photo stays while it fades", () => {
  const one = nextLayers([], place("a"));
  assert.equal(nextLayers(one, null), one);
});
