import assert from "node:assert/strict";
import test from "node:test";
import { BIH_PROJECTION, BIH_SIZE } from "./bih-geo.ts";
import { projectToBih } from "./bih-projection.ts";
import { labelBox, nearestPin, placeLabels } from "./map-labels.ts";

const pin = (name, latitude, longitude) => {
  const [x, y] = projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude);
  return { id: name, name, x, y };
};
/** The curated destinations, as close to each other as they really are. */
const PINS = [
  pin("Banja Luka", 44.772, 17.191), pin("Bjelašnica", 43.715, 18.288), pin("Jahorina", 43.735, 18.569), pin("Jajce", 44.338, 17.27), pin("Mostar", 43.3373, 17.815),
  pin("Neum", 42.923, 17.616), pin("Počitelj", 43.134, 17.732), pin("Sarajevo", 43.859, 18.429), pin("Travnik", 44.227, 17.665), pin("Trebinje", 42.711, 18.344), pin("Višegrad", 43.782, 19.293),
];
const MAP = { left: -30, top: -30, right: 1030, bottom: 1000, size: 44 };
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test("names of places never lie on each other or on another place", () => {
  const sides = placeLabels(PINS, MAP);
  const boxes = PINS.flatMap((one, index) => (sides[index] ? [{ id: one.id, ...labelBox(one, sides[index], MAP) }] : []));
  for (const box of boxes) {
    assert.ok(box.left >= MAP.left && box.right <= MAP.right && box.top >= MAP.top && box.bottom <= MAP.bottom, `${box.id} is outside`);
    for (const other of boxes) if (other !== box) assert.ok(!overlap(box, other), `${box.id} lies on ${other.id}`);
    for (const other of PINS) if (other.id !== box.id) assert.ok(!(other.x > box.left && other.x < box.right && other.y > box.top && other.y < box.bottom), `${box.id} covers the dot of ${other.id}`);
  }
  // On a phone the names are at their largest, and every curated destination still has room for its own.
  assert.equal(boxes.length, PINS.length);
});

test("a name stands to the right, and to the left near the eastern border", () => {
  assert.deepEqual(placeLabels([pin("Jajce", 44.338, 17.27)], MAP), ["right"]);
  assert.deepEqual(placeLabels([pin("Višegrad", 43.782, 19.293)], MAP), ["left"]);
});

test("a name without room is left out, the first in the list keeps its own", () => {
  const crowd = Array.from({ length: 8 }, (_, index) => ({ id: `${index}`, name: "Kujundžiluk", x: 500 + index, y: 500 }));
  const sides = placeLabels(crowd, MAP);
  assert.equal(sides[0], "right");
  assert.ok(sides.includes(null));
});

test("a click takes the closest place, not the one on top", () => {
  const mostar = PINS.find(({ id }) => id === "Mostar");
  const near = nearestPin(PINS, mostar.x + 12, mostar.y + 20, 60);
  assert.equal(near.id, "Mostar");
  assert.equal(nearestPin(PINS, 60, 900, 60), null);
  assert.equal(nearestPin([], 0, 0, 60), null);
});
