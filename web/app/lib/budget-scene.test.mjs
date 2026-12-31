import assert from "node:assert/strict";
import test from "node:test";
import { BUDGET_DIGITS } from "./budget-digits.ts";
import { DIGIT_HEIGHT, layDigits, numberSize } from "./budget-number.ts";
import { ROWS, rowHeights, rowTops } from "./budget-rows.ts";
import { between, coverRow, coverTrip, numberRoom, outlinePath, photoEdge, photoOutline, rowOutline, rowsEdge, scrollToShow, standNumber } from "./budget-scene.ts";


test("the photo takes its share of the window, less of a narrow one", () => {
  assert.deepEqual([900, 1200, 1440, 1920].map((width) => Math.round(photoEdge(width))), [252, 426, 511, 682]);
  // The scrollbar is a part of the window that the page does not get.
  assert.equal(photoEdge(885), 252);
  for (let width = 900; width < 2000; width += 10) assert.ok(photoEdge(width + 10) > photoEdge(width) || width < 910, String(width));
});

test("beside the budget the photo has an uneven right bank and an uneven foot", () => {
  const points = photoOutline({ width: 1440, height: 900, wide: true });
  const bank = points.filter(([x, y]) => x > 400 && y > 0 && y < 880).map(([x]) => x);
  assert.ok(bank.length > 30);
  assert.ok(Math.min(...bank) >= 511.2 - 13 && Math.max(...bank) <= 511.2 + 13);
  assert.ok(Math.max(...bank) - Math.min(...bank) > 8, "it is not a straight line");
  const foot = points.filter(([x, y]) => x < 480 && y > 100).map(([, y]) => y);
  assert.ok(Math.min(...foot) >= 885 && Math.max(...foot) <= 903);
  assert.ok(Math.min(...points.map(([x]) => x)) < 0 && Math.min(...points.map(([, y]) => y)) < 0, "nothing shows at the edges of the window");
});

test("on a phone the photo goes from edge to edge, and only its foot is uneven", () => {
  const points = photoOutline({ width: 390, height: 252, wide: false });
  assert.ok(Math.max(...points.map(([x]) => x)) > 390);
  const foot = points.filter(([x, y]) => x <= 390 && y > 200).map(([, y]) => y);
  assert.ok(Math.min(...foot) >= 246 && Math.max(...foot) <= 258);
});

test("the rows take a little less than half of the window, and less of a narrow one", () => {
  assert.deepEqual([900, 1200, 1440, 1920].map((width) => Math.round(rowsEdge(width))), [378, 561, 674, 899]);
  assert.equal(rowsEdge(885), 378);
});

/** The outlines of all rows as they stand on a page of this width. */
function outlines(width, wide, chosen = 0) {
  const heights = rowHeights(4, chosen, wide);
  return rowTops(heights, wide).map((top, index) => ({ top, height: heights[index], points: rowOutline({ width, top, height: heights[index], index, wide }) }));
}

test("the rows lie one under another with the same gap all along their uneven edges", () => {
  for (const [width, wide] of [[1440, true], [390, false]]) {
    const { gap } = ROWS[wide ? "wide" : "phone"];
    const edge = wide ? rowsEdge(width) : width;
    const rows = outlines(width, wide, 2);
    rows.slice(1).forEach(({ points, top }, index) => {
      const foot = rows[index].points.filter(([x, y]) => x < edge - 30 && y > rows[index].top + rows[index].height / 2);
      const head = points.filter(([x, y]) => x < edge - 30 && y < top + 20);
      assert.ok(foot.length > 5 && head.length > 5);
      for (const [x, y] of foot) {
        const after = head.findIndex(([other]) => other >= x);
        if (after < 1) continue;
        const [[x0, y0], [x1, y1]] = [head[after - 1], head[after]];
        assert.ok(Math.abs(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) - y - gap) < 2.5, `${width}: ${x}`);
      }
    });
  }
});

test("the first photo has no edge at the top of a computer, and an uneven one on a phone", () => {
  const top = (points, x) => Math.min(...points.filter(([own]) => own < x).map(([, y]) => y));
  assert.ok(top(outlines(1440, true)[0].points, 600) <= -14);
  const phone = outlines(390, false)[0].points.slice(0, 12).map(([, y]) => y);
  assert.ok(Math.max(...phone) <= 4 && Math.min(...phone) >= -4 && Math.max(...phone) > Math.min(...phone));
});

test("a row opens into the photo of its trip point by point", () => {
  const row = outlines(1440, true)[2].points;
  const trip = photoOutline({ width: 1440, height: 900, wide: true });
  assert.equal(row.length, trip.length);
  assert.deepEqual(between(row, trip, 0), row);
  assert.deepEqual(between(row, trip, 1), trip);
  const [x, y] = between(row, trip, 0.5)[30];
  assert.deepEqual([x, y], [(row[30][0] + trip[30][0]) / 2, (row[30][1] + trip[30][1]) / 2]);
  assert.equal(outlinePath([[0, 0], [10, 0.25], [10, 20]], 5), "M0.0 -5.0L10.0 -4.8L10.0 15.0Z");
});

test("a photo always reaches past what is seen of it", () => {
  for (const [width, wide] of [[900, true], [1440, true], [2200, true], [390, false], [860, false]]) {
    for (const aspect of [0.66, 1, 1.5, 3]) {
      for (const focus of [0, 0.45, 1]) {
        for (const chosen of [0, 2]) {
          outlines(width, wide, chosen).forEach(({ top, height, points }, index) => {
            const [x, y, w, h] = coverRow({ width, height, index, wide }, aspect, focus);
            const where = `${width} ${aspect} ${focus} row ${index}`;
            assert.ok(Math.abs(w / h - aspect) < 1e-9, where);
            for (const [px, py] of points) assert.ok((px < 0 || px >= x) && (px > width || px <= x + w) && py >= top + y && py <= top + y + h, `${where}: ${px} ${py}`);
          });
        }
        const height = wide ? 936 : 252;
        const [x, y, w, h] = coverTrip({ width, height, wide, screen: 900 }, aspect, focus);
        for (const [px, py] of photoOutline({ width, height, wide })) assert.ok((px < 0 || px >= x) && (px > width || px <= x + w) && (py < 0 || py >= y) && py <= y + h, `${width} ${aspect} ${focus} trip: ${px} ${py}`);
      }
    }
  }
});

test("the photo of a trip does not move when a band opens beside it", () => {
  const at = (height) => coverTrip({ width: 1440, height, wide: true, screen: 900 }, 1.5, 0.45);
  assert.deepEqual(at(936), at(1010));
});

test("the first digit stands under the first letter, and the line under the digits at the foot of their room", () => {
  assert.equal(numberRoom({ width: 820, height: 161 }, true).width, 736);
  assert.equal(numberRoom({ width: 350, height: 122 }, false).width, 346);
  const rounded = ({ x, y, size, width }) => [x, y, size, width].map((value) => Math.round(value * 10) / 10);
  assert.deepEqual(rounded(standNumber({ width: 820, height: 161 }, 100, 3, true)), [-3.5, 161, 100, 300]);
  assert.deepEqual(rounded(standNumber({ width: 350, height: 122 }, 100, 3, false)), [-3.5, 97, 100, 300]);
});

test("the tail of the comma ends above the words under the number", () => {
  // The lowest of the points that the comma goes through. All of them are relative to the one before.
  let y = 0;
  let depth = 0;
  for (const [, letter, numbers] of BUDGET_DIGITS.glyphs[","].d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const last = Number(numbers.match(/-?[\d.]+/g)?.at(-1) ?? 0);
    y = letter === "M" ? last : y + last;
    depth = Math.max(depth, y / BUDGET_DIGITS.units);
  }
  assert.ok(depth > 0.15 && depth < 0.2, String(depth));

  for (const [width, height, wide] of [[819, 189, true], [819, 161, true], [771, 134, true], [1128, 206, true], [538, 168, true], [728, 169, false], [350, 122, false], [320, 122, false]]) {
    for (const text of ["0,00", "68,40", "447,70", "899.999,99"]) {
      const room = { width, height };
      const size = numberSize(text, BUDGET_DIGITS, numberRoom(room, wide));
      const box = standNumber(room, size, layDigits(text, BUDGET_DIGITS).width, wide);
      const where = `${text} in ${width} x ${height}`;
      assert.ok(box.y + depth * size <= height + (wide ? 18 : 14) + 0.5, `${where}: ${box.y + depth * size}`);
      assert.ok(box.y - DIGIT_HEIGHT * size >= -0.5, where);
      if (text === "0,00") assert.ok(DIGIT_HEIGHT * size > 0.75 * height, `${where} is still large`);
    }
  }
});

test("the page moves only as far as the form needs", () => {
  const wide = (top, bottom) => scrollToShow({ top, bottom, screen: 765, wide: true });
  assert.equal(wide(300, 600), 0, "all of it is there");
  assert.equal(wide(500, 800), 75, "up to its foot, with some air");
  assert.equal(wide(200, 1200), 100, "never past its own beginning");
  assert.equal(wide(-300, 0), -400, "back up from the list of days");
  // On a phone the keyboard takes the lower half, so the band goes under the header.
  assert.equal(scrollToShow({ top: 500, bottom: 800, screen: 844, wide: false }), 416);
  assert.equal(scrollToShow({ top: 84, bottom: 384, screen: 844, wide: false }), 0);
});
