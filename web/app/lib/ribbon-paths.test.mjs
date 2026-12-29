import assert from "node:assert/strict";
import test from "node:test";
import { stripEdges } from "./landscape-strips.ts";
import { phoneWave } from "./places-layout.ts";
import {
  bedWidth, CALM, laneOffset, LINE_Y, listShore, PHONE_LINE_Y, PHONE_RIBBON, phoneCourses, phoneLane, phoneLead, phoneRibbon, phoneStream, photoOutline, ribbon, ribbonCourses, RIBBON,
  riverbed, seenRuns,
} from "./ribbon-paths.ts";

const COUNT = 9;
/** Page widths, with the height of the photo on a usual screen of that width. */
const PAGES = [[1440, 837], [900, 700], [1024, 714], [1240, 744], [1920, 960], [2560, 960]];
const near = (actual, expected, delta = 0.01) => assert.ok(Math.abs(actual - expected) <= delta, `${actual} is not ${expected}`);

/** Every way to choose `size` of `items`, in their order. */
function subsets(items, size) {
  if (size === 0) return [[]];
  return items.flatMap((item, index) => subsets(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]));
}

/** All 511 choices of landscapes. */
const CHOICES = Array.from({ length: 2 ** COUNT - 1 }, (_, index) => Array.from({ length: COUNT }, (_, strip) => strip).filter((strip) => (index + 1) & (1 << strip)));

const line = (edges, strip) => [edges[strip] + 26, edges[strip + 1] - 26];
const edgesOf = (bed, open) => stripEdges({ picked: Array.from({ length: COUNT }, (_, strip) => open.includes(strip)), hovered: null, width: bed.width, wide: true });

/** The ribbons of a case. */
function drawn(bed, { open, hits }, flow = 1, edges = edgesOf(bed, open)) {
  return ribbonCourses({ hits, edges, bed }).map((course) => {
    const [left, right] = line(edges, course.strip);
    const next = course.strip + (course.from === "right" ? -1 : 1);
    return { ...course, left, right, runs: ribbon({ course, left, right, crowd: open.includes(next) ? 1 : 0, flow, bed, water: CALM }) };
  });
}

function toSegment([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const share = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - dx * share, y - ay - dy * share);
}

/** The closest two lines come to each other, from middle to middle. */
function apart(one, other) {
  let least = Infinity;
  for (const [from, to] of [[one, other], [other, one]]) for (const { points } of from) for (const point of points) for (const run of to) {
    for (let index = 1; index < run.points.length; index += 1) {
      const [a, b] = [run.points[index - 1], run.points[index]];
      // Too far away to be closer, up and down or sideways.
      if (Math.min(a[1], b[1]) > point[1] + least || Math.max(a[1], b[1]) < point[1] - least) continue;
      if (Math.min(a[0], b[0]) > point[0] + least || Math.max(a[0], b[0]) < point[0] - least) continue;
      least = Math.min(least, toSegment(point, a, b));
    }
  }
  return least;
}

/** The radius of the tightest bend of a line. */
function tightest(points) {
  let least = Infinity;
  for (let index = 2; index < points.length; index += 1) {
    const [[ax, ay], [bx, by], [cx, cy]] = [points[index - 2], points[index - 1], points[index]];
    const twice = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    if (twice > 1e-6) least = Math.min(least, (Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay)) / (2 * twice));
  }
  return least;
}

/** The worst of all cases, looked for once: every choice on the usual screen, and every fourth on the others. */
const worst = (() => {
  const found = {};
  const note = (what, value, where) => { if (!(found[what]?.value <= value)) found[what] = { value, where }; };
  for (const [width, height] of PAGES) {
    const bed = riverbed(width, height);
    const photo = [{ points: photoOutline(bed, CALM) }];
    CHOICES.filter((_, index) => width === PAGES[0][0] || index % 4 === 0).forEach((open) => {
      const edges = edgesOf(bed, open);
      // A ribbon looks the same for every place that puts it in the same lane, so it is looked at once.
      const known = new Map();
      for (const hits of subsets(open, Math.min(3, open.length))) {
        const where = `${width} px, open ${open}, answers ${hits}`;
        const ribbons = drawn(bed, { open, hits }, 1, edges);
        const cornered = ribbons.some(({ from }) => from === "left") ? 1 : 0;
        const once = (key, look) => { if (!known.has(key)) { known.set(key, true); look(); } };
        ribbons.forEach(({ strip, rank, from, runs }, index) => {
          for (const other of ribbons.slice(index + 1)) {
            once(`${strip}-${rank}/${other.strip}-${other.rank}`, () => note("ribbons", apart(runs, other.runs) - RIBBON, `${where}: ${strip} and ${other.strip}`));
          }
          once(`${strip}-${rank}/${cornered}`, () => {
            const shore = Array.from({ length: 24 }, (_, step) => [listShore(bed.top + 6 + step * 28, ribbons.length, cornered, bed, CALM), bed.top + 6 + step * 28]);
            note("list", apart(runs, [{ points: shore }]) - RIBBON / 2, `${where}: ${strip}`);
          });
          once(`${strip}-${rank}`, () => {
            note("photo", apart(runs, photo) - RIBBON / 2, `${where}: ${strip}`);
            for (const other of open.filter((one) => one !== strip)) {
              note("lines", apart(runs, [{ points: line(edges, other).map((x) => [x, LINE_Y]) }]) - RIBBON, `${where}: ${strip} and the line of ${other}`);
            }
            for (const { points } of runs) {
              note(from === "above" ? "fork" : "bend", tightest(points), `${where}: ${strip}`);
              note("names", Math.min(...points.map(([, y]) => y)) - LINE_Y, `${where}: ${strip}`);
            }
          });
        });
      }
    });
  }
  return found;
})();
const atLeast = ({ value, where }, least) => assert.ok(value >= least, `${value.toFixed(1)} instead of ${least} at ${where}`);

test("for none of the 511 choices do ribbons cross or touch each other, or the lines of other landscapes", () => {
  atLeast(worst.ribbons, 5);
  atLeast(worst.lines, 5);
});

test("the ribbons run in the night between the list and the photo", () => {
  atLeast(worst.photo, 11);
  atLeast(worst.list, 7);
});

test("no ribbon goes up into the names of the landscapes", () => atLeast(worst.names, 0));

test("a ribbon has no sharp bends, only two short halves that meet turn a little sooner", () => {
  atLeast(worst.bend, 4 * RIBBON);
  atLeast(worst.fork, 1.8 * RIBBON);
});

test("the approved picture: the river turns down beside the list, and the vineyard goes round the photo", () => {
  const ribbons = drawn(riverbed(1440, 837), { open: [3, 5, 7], hits: [3, 5, 7] });
  assert.deepEqual(ribbons.map(({ strip, lane, from }) => [strip, lane, from]), [[3, 2, "left"], [5, 1, "right"], [7, 0, "right"]]);
  // A landscape right above its lane pours down in the middle.
  const [alone] = drawn(riverbed(1440, 837), { open: [3], hits: [3] });
  assert.equal(alone.from, "above");
  assert.equal(alone.runs.length, 2);
});

test("at the end the ribbons lie side by side in the order of the landscapes", () => {
  const bed = riverbed(1440, 837);
  const ends = drawn(bed, { open: [0, 4, 8], hits: [0, 4, 8] }).map(({ runs }) => runs[0].points.at(-1));
  const [bankX] = photoOutline(bed, CALM).at(-1);
  near(ends[1][0] - ends[0][0], 17, 0.3);
  near(ends[2][0] - ends[1][0], 17, 0.3);
  near(bankX - ends[2][0], laneOffset(0), 0.3);
  for (const [, y] of ends) assert.ok(y >= bed.top + bed.height);
});

test("before anything flows a ribbon is the line under the name", () => {
  const bed = riverbed(1440, 837);
  for (const strip of [0, 3, 8]) {
    const [{ left, right, runs }] = drawn(bed, { open: [strip], hits: [strip] }, 0);
    near(runs.reduce((sum, { under }) => sum + under, 0), right - left, 0.001);
    for (const { points } of runs) {
      assert.ok([left, right].some((end) => Math.abs(points[0][0] - end) < 0.001));
      near(points[1][1], LINE_Y);
    }
  }
});

test("the night between the list and the photo opens with every ribbon", () => {
  assert.deepEqual([0, 1, 2, 3].map(bedWidth), [13, 36, 53, 70]);
  assert.ok(bedWidth(0.5) > 13 && bedWidth(0.5) < 36);
});

const long = (points) => points.reduce((sum, point, index) => (index ? sum + Math.hypot(point[0] - points[index - 1][0], point[1] - points[index - 1][1]) : 0), 0);

test("a line is drawn from its first end, and the way down after it", () => {
  const runs = [{ points: [[0, 0], [100, 0], [100, 300]], under: 100 }];
  assert.deepEqual(seenRuns(runs, 0.5, 0), [[[0, 0], [50, 0]]]);
  assert.deepEqual(seenRuns(runs, 1, 0), [[[0, 0], [100, 0]]]);
  assert.deepEqual(seenRuns(runs, 1, 0.5), [[[0, 0], [100, 0], [100, 150]]]);
  assert.deepEqual(seenRuns(runs, 1, 1), [runs[0].points]);
  // A line that is not all there yet when it begins to flow goes on growing.
  near(long(seenRuns(runs, 0.5, 0.5)[0]), 50 + 150);
});

test("two halves run off together, and the short one waits at its end", () => {
  const runs = [{ points: [[0, 0], [100, 0], [100, 400]], under: 100 }, { points: [[180, 0], [100, 0], [100, 60]], under: 80 }];
  const [first, second] = seenRuns(runs, 1, 0.1);
  near(long(first) - 100, 40);
  near(long(second) - 80, 40);
  assert.deepEqual(seenRuns(runs, 1, 1)[1], runs[1].points);
});

/* ---------- A phone ---------- */

/** The top of the photo of the first place, with the row of landscapes scrolled aside by `scrolled`. */
const phoneBank = (lanes, scrolled = 0) => (x) => phoneLead({ first: true, lanes }) + phoneWave(0, x - scrolled);
const phoneLine = (edges, strip) => [edges[strip] + 14, edges[strip + 1] - 14];
const phoneDrawn = ({ edges, width = 390, open, hits, scrolled = 0, flow = 1 }) => phoneCourses({ hits, first: true, edges, width }).map(({ strip, lane, from }) => {
  const [left, right] = phoneLine(edges, strip);
  const towards = from === "rightwards" ? 1 : -1;
  const until = towards < 0 ? -30 : edges.at(-1) + 30;
  return { strip, runs: [phoneRibbon({ lane, left, right, towards, crowd: open.includes(strip + towards) ? 1 : 0, flow, bank: phoneBank(hits.length, scrolled), until })] };
});

const phoneWorst = (() => {
  const found = {};
  const note = (what, value, where) => { if (!(found[what]?.value <= value)) found[what] = { value, where }; };
  for (const width of [320, 390, 768]) CHOICES.forEach((open, index) => {
    if (width !== 390 && index % 5 !== 0) return;
    const edges = stripEdges({ picked: Array.from({ length: COUNT }, (_, strip) => open.includes(strip)), hovered: null, width, wide: false });
    const scrolled = (edges[COUNT] - width) * ((index % 3) / 2);
    // A ribbon looks the same for every place that puts it in the same lane under as many others, so it is looked at once.
    const known = new Set();
    const once = (key, look) => { if (!known.has(key)) { known.add(key); look(); } };
    for (const hits of subsets(open, Math.min(3, open.length))) {
      const ribbons = phoneDrawn({ edges, width, open, hits, scrolled });
      const where = `${width} px, open ${open}, answers ${hits}`;
      ribbons.forEach(({ strip, runs }, rank) => {
        for (const other of ribbons.slice(rank + 1)) once(`${strip}-${rank}/${other.strip}-${ribbons.indexOf(other)}`, () => note("ribbons", apart(runs, other.runs) - PHONE_RIBBON, `${where}: ${strip} and ${other.strip}`));
        // One that is alone may flow to the other side.
        once(`${strip}-${hits.length === 1 ? "alone" : rank}`, () => {
          for (const other of open.filter((one) => one !== strip)) note("lines", apart(runs, [{ points: phoneLine(edges, other).map((x) => [x, PHONE_LINE_Y]) }]) - PHONE_RIBBON, `${where}: ${strip} and the line of ${other}`);
          const [{ points }] = runs;
          note("photo", apart(runs, [{ points: points.map(([x]) => [x, phoneBank(hits.length, scrolled)(x)]) }]) - PHONE_RIBBON / 2, `${where}: ${strip}`);
          note("bend", tightest(points), `${where}: ${strip}`);
          note("names", Math.min(...points.map(([, y]) => y)) - PHONE_LINE_Y, `${where}: ${strip}`);
        });
      });
    }
  });
  return found;
})();

test("on a phone no ribbon crosses or touches another one, the line of another landscape, the names or the photo", () => {
  atLeast(phoneWorst.ribbons, 4);
  atLeast(phoneWorst.lines, 4);
  atLeast(phoneWorst.names, 0);
  atLeast(phoneWorst.photo, 8);
});

test("on a phone the bends are as round as in the approved picture", () => atLeast(phoneWorst.bend, 45));

test("on a phone a ribbon runs from the right end of its line, down to the photo and off the page on the left", () => {
  const [{ points, under }] = phoneDrawn({ edges: [0, 46, 92, 138, 302, 348, 512, 558, 722, 768], open: [3, 5, 7], hits: [3, 5, 7] })[0].runs;
  assert.deepEqual(points[0], [288, PHONE_LINE_Y]);
  assert.equal(under, 288 - 152);
  for (let index = 1; index < points.length; index += 1) assert.ok(points[index][0] < points[index - 1][0]);
  const [x, y] = points.at(-1);
  assert.ok(x <= -30);
  near(y, phoneBank(3)(x) - phoneLane(2), 0.001);
});

test("on a phone a ribbon that would be off the page at once flows on to the right", () => {
  const edges = [0, 164, 210, 256, 302, 348, 394, 440, 486, 532];
  const [{ points, under }] = phoneDrawn({ edges, open: [0], hits: [0] })[0].runs;
  assert.deepEqual(points[0], [14, PHONE_LINE_Y]);
  assert.equal(under, 150 - 14);
  for (let index = 1; index < points.length; index += 1) assert.ok(points[index][0] > points[index - 1][0]);
  const [x, y] = points.at(-1);
  assert.ok(x >= 562);
  near(y, phoneBank(1)(x) - phoneLane(0), 0.001);
});

test("a ribbon whose landscape was swiped off the page still flows to its own side, and ends soon", () => {
  const ribbon = { lane: 0, left: 152, right: 288, crowd: 0, flow: 1, bank: phoneBank(1) };
  const leftwards = phoneRibbon({ ...ribbon, towards: -1, until: 400 }).points;
  const rightwards = phoneRibbon({ ...ribbon, towards: 1, until: 20 }).points;
  for (const [points, towards] of [[leftwards, -1], [rightwards, 1]]) {
    assert.ok(points.length < 25);
    for (let index = 1; index < points.length; index += 1) assert.ok(towards * (points[index][0] - points[index - 1][0]) > 0);
  }
});

test("before anything flows on a phone, a ribbon is the line under the name and its straight continuation", () => {
  for (const edges of [[0, 46, 210, 256], [0, 460, 624, 670]]) {
    const [{ runs }] = phoneDrawn({ edges, open: [1], hits: [1], flow: 0 });
    for (const [, y] of runs[0].points) near(y, PHONE_LINE_Y);
  }
});

test("on a phone the ribbons of the first place come from the names, and those of any other from the right edge", () => {
  const edges = [0, 46, 92, 256, 302, 466, 512, 558, 604, 650];
  assert.deepEqual(phoneCourses({ hits: [2, 4], first: true, edges, width: 390 }), [
    { strip: 2, rank: 0, lane: 1, from: "leftwards" }, { strip: 4, rank: 1, lane: 0, from: "leftwards" },
  ]);
  assert.deepEqual(phoneCourses({ hits: [2, 4], first: false, edges, width: 390 }).map(({ from }) => from), ["edge", "edge"]);
  assert.deepEqual(phoneCourses({ hits: [], first: true, edges, width: 390 }), []);
});

test("a single ribbon flows to the side with more of the page, wherever its landscape can be swiped to", () => {
  const from = (strip, width) => {
    const edges = stripEdges({ picked: Array.from({ length: COUNT }, (_, index) => index === strip), hovered: null, width, wide: false });
    return phoneCourses({ hits: [strip], first: true, edges, width })[0].from;
  };
  assert.deepEqual([0, 1, 2, 3, 5, 8].map((strip) => from(strip, 390)), ["rightwards", "rightwards", "rightwards", "leftwards", "leftwards", "leftwards"]);
  assert.deepEqual([0, 3, 4, 8].map((strip) => from(strip, 768)), ["rightwards", "rightwards", "leftwards", "leftwards"]);
});

test("the night above a photo grows with its ribbons, and is larger under the landscapes", () => {
  assert.deepEqual([1, 2, 3].map((lanes) => phoneLead({ first: true, lanes })), [74, 74, 74]);
  assert.deepEqual([0, 1, 2, 3].map((lanes) => phoneLead({ first: false, lanes })), [32, 32, 45, 58]);
  for (const lanes of [4, 6, 9]) assert.ok(phoneLead({ first: true, lanes }) - phoneLane(lanes - 1) >= 35);
});

test("beside a place further down the ribbons come in from the right edge and lie one under the other", () => {
  const bank = (x) => 500 + phoneWave(2, x);
  const [top, bottom] = [1, 0].map((lane) => phoneStream({ lane, bank, from: 420, towards: -1, until: -30 }));
  assert.equal(top[0][0], 420);
  assert.ok(top.at(-1)[0] <= -30);
  top.forEach(([x, y], index) => { near(bottom[index][0], x); near(bottom[index][1] - y, 13); });
  assert.deepEqual([phoneLane(0), phoneLane(1), phoneLane(2)], [13, 26, 39]);
});
