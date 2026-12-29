import assert from "node:assert/strict";
import test from "node:test";
import {
  creditSpot, nameScales, nameSpacing, nameTop, neededHeight, phoneOutline, phonePicture, phonePlace, phoneSize, phoneWave, PICTURE_SPILL, pictureTop, placesSize, rowHeights, rowOutline, wipeOutline,
} from "./places-layout.ts";

const near = (actual, expected, delta = 0.01) => assert.ok(Math.abs(actual - expected) <= delta, `${actual} is not ${expected}`);
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
const shore = () => 530;
/** The x of every point of an outline, and the y. */
const xs = (sides) => sides.flat().map(([x]) => x);
const ys = (sides) => sides.flat().map(([, y]) => y);

test("the approved sizes on a usual screen", () => {
  const size = placesSize({ width: 1440, screen: 900 });
  near(size.height, 837);
  near(size.closed, 112.2, 0.1);
  near(size.name, 104, 0.1);
  near(size.small, 42, 0.1);
});

test("the photo is never smaller than its words need nor larger than one look", () => {
  assert.equal(placesSize({ width: 1024, screen: 600 }).height, 700);
  assert.equal(placesSize({ width: 2560, screen: 1400 }).height, 960);
  for (const width of [900, 1024, 1920, 3840]) {
    const { name, small } = placesSize({ width, screen: 900 });
    assert.ok(name >= 72 && name <= 124 && small >= 32 && small <= 48);
  }
});

test("the photo grows when the words of an open place need more room", () => {
  const { height, closed } = placesSize({ width: 1024, screen: 768 });
  const needed = neededHeight({ size: placesSize({ width: 1024, screen: 768 }), nameHeight: 74, words: 330 });
  assert.ok(needed > height - 6 - 4 * closed);
  const rows = rowHeights({ height, closed, count: 5, open: 2, near: null, needed });
  near(rows[2], needed);
  assert.deepEqual(rows.filter((_, index) => index !== 2), [closed, closed, closed, closed]);
});

test("the rows are together as tall as the photo, less the small step at the top", () => {
  const { height, closed } = placesSize({ width: 1440, screen: 900 });
  for (const count of [1, 2, 5]) for (let open = 0; open < count; open += 1) {
    const rows = rowHeights({ height, closed, count, open, near: null, needed: 300 });
    assert.equal(rows.length, count);
    near(sum(rows), height - 6);
    assert.equal(rows.indexOf(Math.max(...rows)), open);
  }
});

test("a row under the mouse grows at the cost of the open one, but the words keep their room", () => {
  const { height, closed } = placesSize({ width: 1440, screen: 900 });
  const calm = rowHeights({ height, closed, count: 5, open: 0, near: null, needed: 300 });
  const rows = rowHeights({ height, closed, count: 5, open: 0, near: 3, needed: 300 });
  near(rows[3], closed * 1.34);
  near(sum(rows), sum(calm));
  const tight = rowHeights({ height, closed, count: 5, open: 0, near: 3, needed: calm[0] - 10 });
  near(tight[0], calm[0] - 10);
  near(tight[3], closed + 10);
  assert.deepEqual(rowHeights({ height, closed, count: 5, open: 0, near: 0, needed: 300 }), calm);
});

test("a name is as large as its room allows, and a closed one is never larger than the open one", () => {
  const size = { name: 104, small: 42, letters: 8 };
  const { open, closed } = nameScales({ ...size, natural: 380, room: 460 });
  assert.deepEqual([open, closed], [1, 42 / 104]);
  near(nameScales({ ...size, natural: 920, room: 460 }).open, 0.5);
  const long = nameScales({ ...size, natural: 1840, room: 460 });
  near(long.open, 0.25);
  assert.ok(long.closed <= long.open);
  near(long.width, 460);
  const unknown = nameScales({ ...size, natural: 0, letters: 0, room: 460 });
  assert.deepEqual([unknown.open, unknown.closed], [1, 42 / 104]);
});

test("the letters of a closed name stand further apart, so it is wider than its size alone says", () => {
  const { closed, width } = nameScales({ name: 100, small: 40, natural: 400, letters: 10, room: 460 });
  near(closed, 0.4);
  near(width, 0.4 * (400 + 10 * 100 * (nameSpacing(0) - nameSpacing(1))));
  assert.ok(nameSpacing(0) > nameSpacing(1));
});

test("two rows share the wavy line between them", () => {
  const row = (slot) => rowOutline({ slot, y: 90 + slot * 112, height: 112, open: 0, shore });
  const [, , bottom] = row(1);
  const [top] = row(2);
  const at = (side, x) => side.reduce((best, point) => (Math.abs(point[0] - x) < Math.abs(best[0] - x) ? point : best));
  for (const x of [60, 240, 420]) near(at(bottom, x)[1] - 112, at(top, x)[1], 0.6);
});

test("a closed row is a picture from the edge of the page to the shore", () => {
  const sides = rowOutline({ slot: 0, y: 90, height: 112, open: 0, shore });
  assert.equal(sides.length, 4);
  near(Math.min(...xs(sides)), -6);
  near(Math.max(...xs(sides)), 530);
  // The waves stay inside of what the picture spills over the row.
  assert.ok(Math.min(...ys(sides)) >= 0 && Math.max(...ys(sides)) <= 112 + 2 * PICTURE_SPILL);
});

test("the picture of an opening row leaves to the right, and nothing is left of it at the end", () => {
  const left = [0, 0.2, 0.5, 0.7].map((open) => Math.min(...xs(rowOutline({ slot: 0, y: 90, height: 200, open, shore }))));
  for (let index = 1; index < left.length; index += 1) assert.ok(left[index] > left[index - 1]);
  assert.equal(rowOutline({ slot: 0, y: 90, height: 380, open: 1, shore }), null);
});

test("the picture of a row covers it at any height, with the best part in the middle", () => {
  for (const height of [40, 112, 150, 380]) for (const focusY of [0, 0.4, 1]) {
    const picture = 407;
    const top = pictureTop({ picture, height, focusY });
    assert.ok(top <= 0 && top + picture >= Math.min(picture, height + 2 * PICTURE_SPILL) - 0.001);
  }
  near(pictureTop({ picture: 407, height: 112, focusY: 0.5 }) + 407 * 0.5, 112 / 2 + PICTURE_SPILL);
});

test("a closed name stands in the middle of its row together with the words under it, also when those take two lines", () => {
  const row = { height: 96, small: 34 };
  const free = (top, tags) => [top, 96 - top - 34 - 10 - tags];
  for (const tags of [18, 36]) {
    const [above, under] = free(nameTop({ ...row, tags, open: 0 }), tags);
    near(above, under, 1.5);
    assert.ok(above >= 8, `only ${above}`);
  }
  assert.equal(nameTop({ ...row, tags: 36, open: 1 }), nameTop({ ...row, tags: 18, open: 1 }));
});

test("the credit of a row stands beside the tags, and beside the name only where it has more room there", () => {
  const row = { across: { up: 544, low: 544 }, gutter: 48, name: 160, tags: 188, credit: 160 };
  assert.deepEqual(creditSpot(row), { up: false, room: 544 - 48 - 188 - 32 });
  // Trebević in English at 900 px: three long tags and a short name.
  const narrow = { ...row, across: { up: 350, low: 350 }, gutter: 36 };
  assert.deepEqual(creditSpot({ ...narrow, name: 126, tags: 240, credit: 120 }), { up: true, room: 350 - 36 - 126 - 32 });
  // Neither has room for all of it: it breaks where there is more.
  assert.deepEqual(creditSpot({ ...narrow, name: 222, tags: 190, credit: 205 }), { up: false, room: 92 });
  // Ribbons that come from the left take away some of the first row, most at its top.
  assert.deepEqual(creditSpot({ ...narrow, across: { up: 312, low: 350 }, name: 190, tags: 214, credit: 160 }), { up: false, room: 68 });
});

test("a new photo comes in from the left and covers everything at the end", () => {
  const box = { width: 910, height: 861, time: 0 };
  assert.ok(Math.max(...xs(wipeOutline({ ...box, share: 0 }))) < 0);
  assert.ok(Math.max(...xs(wipeOutline({ ...box, share: 0.5 }))) > 300);
  assert.equal(wipeOutline({ ...box, share: 1 }), null);
});

/* ---------- A phone ---------- */

test("the approved sizes on a phone", () => {
  assert.deepEqual(phoneSize({ width: 390, screen: 740 }), { photo: 390 * 1.02, closed: 96, name: 72, small: 34 });
  assert.equal(phoneSize({ width: 320, screen: 500 }).photo, 1.02 * 320);
  assert.equal(phoneSize({ width: 768, screen: 1000 }).photo, 430);
});

test("a phone on its side still shows a whole photo with its name under it", () => {
  for (const screen of [280, 330, 390]) {
    const { photo } = phoneSize({ width: 844, screen });
    assert.ok(photo <= Math.max(220, screen * 0.8) && photo >= 220, `${photo} on ${screen}`);
  }
});

test("under the photo of an open place stand its name and its words, and then the next place", () => {
  const place = phonePlace({ size: phoneSize({ width: 390, screen: 740 }), lead: 74, nameHeight: 72, words: 200 });
  near(place.name, 74 + 397.8 + 22);
  near(place.words, place.name + 72 + 16);
  near(place.height, place.words + 200 + 40);
});

test("two places on a phone share the wavy line between them", () => {
  const row = (slot) => phoneOutline({ slot, width: 390, height: 96, open: 0 });
  const [, , bottom] = row(1);
  const [top] = row(2);
  const at = (side, x) => side.reduce((best, point) => (Math.abs(point[0] - x) < Math.abs(best[0] - x) ? point : best));
  for (const x of [10, 150, 300, 380]) near(at(bottom, x)[1] - 96, at(top, x)[1], 0.6);
  for (const slot of [0, 1.5, 4]) for (const open of [0, 0.5, 1]) {
    const sides = phoneOutline({ slot, width: 390, height: 398, open });
    assert.ok(Math.min(...xs(sides)) < 0 && Math.max(...xs(sides)) > 390);
    // The waves stay inside of what the picture spills over the row.
    assert.ok(Math.min(...ys(sides)) >= 0 && Math.max(...ys(sides)) <= 398 + 2 * PICTURE_SPILL);
  }
  near(phoneOutline({ slot: 0, width: 390, height: 398, open: 1 })[0][5][1], PICTURE_SPILL + phoneWave(0, phoneOutline({ slot: 0, width: 390, height: 398, open: 1 })[0][5][0]));
});

test("a photo grows into its place on a phone without ever leaving an edge free, whatever its proportions", () => {
  for (const width of [320, 390, 844]) for (const aspect of [0.75, 1.33, 1.5, 1.77, 2.95]) {
    const full = phoneSize({ width, screen: 390 }).photo;
    for (const open of [0, 0.3, 0.7, 1]) for (const focusY of [0, 0.45, 0.9]) {
      const height = 96 + (full - 96) * open;
      const { size, scale, x, y } = phonePicture({ width, full, height, aspect, focusY, open });
      const [across, down] = [size.width * scale, size.height * scale];
      near(size.width / size.height, aspect, 0.001);
      const where = `${width} px, ${aspect}, open ${open}`;
      assert.ok(x <= 0.001 && x + across >= width - 0.001, `${where}: sideways`);
      assert.ok(y <= 0.001 && y + down >= height + 2 * PICTURE_SPILL - 0.001, `${where}: up and down`);
    }
  }
});

test("an open photo on a phone is as large as it has to be and no larger, and a closed one shows its full width", () => {
  const open = phonePicture({ width: 390, full: 398, height: 398, aspect: 1.5, focusY: 0.45, open: 1 });
  assert.deepEqual(open.size, { width: 418 * 1.5, height: 418 });
  assert.equal(open.scale, 1);
  const closed = phonePicture({ width: 390, full: 398, height: 96, aspect: 1.5, focusY: 0.45, open: 0 });
  near(closed.size.width * closed.scale, 390);
  // A portrait photo is seen almost whole.
  assert.equal(phonePicture({ width: 390, full: 398, height: 398, aspect: 0.75, focusY: 0.45, open: 1 }).size.width, 390);
});
