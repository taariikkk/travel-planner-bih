import { cancelFrame, frame, type MotionValue } from "motion/react";
import {
  bandHeights, bankLine, bankStiffness, creditsFit, mix, nameScale, photoFrame, type Point, SENTENCE_SIZE, sentenceSize, sideBySide, smooth, softPath, SPILL,
  stripEdges, stripLook, stripOutline, underline, WIDE_QUERY,
} from "../lib/landscape-strips";
import type { GroundLine, GroundStore } from "./ground";
import { all, one, px } from "../components/tok/parts";
import { createSprings, PIXEL, SHARE, type Spring } from "../components/tok/springs";

/** What the traveller has picked, and what they are looking at. */
export type LandscapeState = { picked: readonly boolean[]; hovered: number | null };

const SPRINGS = {
  open: [90, 0.9, SHARE], veil: [120, 1, SHARE], zoom: [60, 1, SHARE], name: [130, 0.85, SHARE], underlined: [90, 1, SHARE], shift: [60, 1, PIXEL],
  top: [90, 1, PIXEL], tall: [70, 1, PIXEL], scroll: [60, 1, PIXEL], entrance: [34, 0.82, PIXEL],
} as const satisfies Record<string, Spring>;
const BANK_RATIO = 0.82;

/** The landscapes begin here on a computer, unless the sentence above them needs more room. */
const WIDE_TOP = 264;
const GAP = { wide: 27, phone: 22 } as const;
/** Beside a computer a credit ends above the name (its top, the name with its foot, a gap). A longer one takes a second line. */
const AROUND_CREDIT = 42 + 46 + 42 + 4;
/** The columns of a standing name and of the credit beside it. */
const COLUMNS = 31;
/** How far a photo follows the mouse, from one bank to the other. */
const FOLLOW = 26;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Draws the landscapes past React, at most once a frame and only while something moves. React renders the parts, which are
 * found by `data-part`, and never touches the styles that are set here. The page around the landscapes gets its final
 * height at once, so nothing below them is laid out again while they move. Every drawing is told to `ground`, where the places
 * stand: the lines under the names are the beginning of the ribbons, so places-drawing.ts draws them.
 */
export function createLandscapeDrawing(stage: HTMLElement, focus: readonly number[], ground: GroundStore) {
  const say = one<HTMLElement>(stage, "say");
  const screen = one<HTMLElement>(stage, "screen");
  const bands = one<HTMLElement>(stage, "bands");
  const track = one<HTMLElement>(stage, "track");
  const bankPaths = all<SVGPathElement>(stage, "bank");
  const lines = one<SVGGElement>(stage, "lines");
  const { value: moving, go, put, arrived, destroy: stopSprings } = createSprings(() => frame.render(draw));
  const strips = all<HTMLElement>(stage, "band").map((band) => ({
    band,
    photo: one<HTMLElement>(band, "photo"),
    veilPart: one<HTMLElement>(band, "veil"),
    credit: one<HTMLElement>(band, "credit"),
    namePart: one<HTMLElement>(band, "name"),
    uprightName: one<HTMLElement>(band, "upright-name"),
    open: moving(0),
    veil: moving(0),
    zoom: moving(1),
    name: moving(1),
    underlined: moving(0),
    shift: moving(0),
    /** The name at its full size, and how far the right bank leans in beside the credit. */
    nameWidth: 0,
    lean: 0,
  }));
  const count = strips.length;
  const banks = Array.from({ length: count + 1 }, () => moving(0));
  const top = moving(0);
  const tall = moving(0);
  const scroll = moving(0);

  const wideQuery = window.matchMedia(WIDE_QUERY);
  const stillQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const left = new AbortController();
  let state: LandscapeState | null = null;
  let size = { wide: true, width: 0, screen: 0, top: WIDE_TOP, start: 0, chosen: 0 };
  /** The longest credit and standing name of one landscape together. */
  let longest = 0;
  /** The landscape that was touched last: the banks beside it move first. */
  let touched = Math.floor(count / 2);
  /** On a phone the row glides until the opened landscape is in the middle, or until a finger takes it over. */
  let gliding = false;
  /** How far it is swiped. Remembered, because asking the page in the middle of a drawing would lay it out once more. */
  let swiped = 0;

  ground.lend(all<SVGPathElement>(stage, "line"));
  for (const event of ["touchstart", "wheel", "focusin"]) bands.addEventListener(event, () => { gliding = false; }, { passive: true, signal: left.signal });
  bands.addEventListener("scroll", () => {
    swiped = bands.scrollLeft;
    const now = ground.get();
    if (now && !now.wide) ground.tell({ ...now, swiped }, false);
  }, { passive: true, signal: left.signal });

  /** Reads everything the page decides: its width, the height of the first screen, and the words with their font and language. */
  function measure() {
    const wide = wideQuery.matches;
    const sentence = one<HTMLElement>(say, "sentence");
    sentence.style.fontSize = "";
    delete sentence.dataset.lines;
    if (wide) {
      const { size: fitting, lines } = sentenceSize(sentence.scrollWidth, sentence.clientWidth);
      if (fitting < SENTENCE_SIZE) sentence.style.fontSize = px(fitting);
      if (lines > 1) sentence.dataset.lines = String(lines);
    }
    const height = screen.clientHeight;
    const from = Math.max(wide ? WIDE_TOP : 0, say.offsetHeight + (wide ? GAP.wide : GAP.phone));
    size = { wide, width: screen.clientWidth, screen: height, top: from, ...bandHeights({ screen: height, top: from, wide }) };
    bands.style.setProperty("--credit", wide ? px(size.chosen - AROUND_CREDIT) : "none");
    longest = Math.max(...strips.map(({ credit, uprightName }) => credit.offsetHeight + uprightName.offsetHeight));
    const credit = Math.max(...strips.map((strip) => strip.credit.offsetHeight));
    bands.toggleAttribute("data-crowded", !wide && !creditsFit({ height: size.chosen, credit, name: strips[0].namePart.offsetHeight }));
    strips.forEach((strip, index) => {
      strip.nameWidth = strip.namePart.offsetWidth;
      const until = 46 + strip.credit.offsetHeight;
      const beside = bankLine(index + 1, 0, { count, height: 640, wide, speed: 0, time: 0 }).filter(([, y]) => y >= 40 && y <= until);
      strip.lean = wide && index < count - 1 ? Math.min(0, ...beside.map(([x]) => x)) : 0;
    });
  }

  function aim(next: LandscapeState, atOnce: boolean) {
    const { picked, hovered } = next;
    const changed = state ? picked.findIndex((open, index) => open !== state!.picked[index]) : -1;
    state = next;
    const { wide, width } = size;
    const any = picked.includes(true);
    const edges = stripEdges({ picked, hovered, width, wide });
    ground.settle(hovered === null ? edges : stripEdges({ picked, hovered: null, width, wide }));
    if (hovered !== null || changed >= 0) touched = hovered ?? changed;

    banks.forEach((bank, index) => go(bank, edges[index], [bankStiffness(index, touched), BANK_RATIO, PIXEL], atOnce));
    strips.forEach((strip, index) => {
      const open = picked[index];
      const near = index === hovered;
      const look = stripLook({ open, near, any });
      go(strip.open, open ? 1 : 0, SPRINGS.open, atOnce);
      go(strip.veil, look.veil, SPRINGS.veil, atOnce);
      go(strip.name, look.name, SPRINGS.name, atOnce);
      go(strip.zoom, near ? 1.07 : 1, SPRINGS.zoom, atOnce);
      go(strip.underlined, open || near ? 1 : 0, SPRINGS.underlined, atOnce);
      if (!near) go(strip.shift, 0, SPRINGS.shift, atOnce);
    });

    const height = any ? size.chosen : size.start;
    go(top, size.top, SPRINGS.top, atOnce);
    go(tall, height, SPRINGS.tall, atOnce);
    stage.style.height = px(size.top + height);

    if (!wide && changed >= 0 && picked[changed]) {
      const middle = (edges[changed] + edges[changed + 1]) / 2;
      put(scroll, bands.scrollLeft);
      gliding = true;
      go(scroll, clamp(middle - width / 2, 0, edges[count] - width), SPRINGS.scroll, atOnce);
    }

    if (atOnce) drawNow();
    else frame.render(draw);
  }

  /** The first time, with nothing picked: the landscapes part once from the middle of the page and come out of the dark. */
  function enter(next: LandscapeState) {
    aim(next, true);
    const from = (value: MotionValue<number>, start: number, spring: Spring) => {
      const to = value.get();
      put(value, start);
      go(value, to, spring);
    };
    for (const bank of banks.slice(1, -1)) from(bank, size.width / 2, SPRINGS.entrance);
    for (const { veil, name } of strips) {
      from(veil, 0.85, SPRINGS.veil);
      from(name, 0.2, SPRINGS.name);
    }
    drawNow();
  }

  const draw = () => paint(false);
  function drawNow() {
    cancelFrame(draw);
    paint(true);
  }

  function paint(atOnce: boolean) {
    if (!state) return;
    const { wide, width } = size;
    const spill = wide ? SPILL.wide : SPILL.phone;
    const height = tall.get();
    const edges = banks.map((bank) => bank.get());
    const time = performance.now() / 1000;
    const outlines = banks.map((bank, index) => bankLine(index, edges[index], { count, height, wide, speed: bank.getVelocity(), time }));
    const under: GroundLine[] = [];
    const apart = wide ? 0 : sideBySide(height, longest);

    bands.style.transform = `translateY(${px(top.get())})`;
    bands.style.height = px(height + 4);
    track.style.width = px(edges[count]);
    lines.setAttribute("transform", `translate(0 ${height.toFixed(1)})`);

    strips.forEach((strip, index) => {
      const x = edges[index];
      const across = Math.max(0, edges[index + 1] - x);
      const open = clamp(strip.open.get(), 0, 1);
      const share = clamp(strip.underlined.get(), 0, 1);

      strip.band.style.left = px(x - spill);
      strip.band.style.width = px(across + 2 * spill);
      const sides = stripOutline(outlines[index], outlines[index + 1], wide).map((side) => side.map(([at, y]): Point => [at - x + spill, y]));
      strip.band.style.clipPath = `path("${softPath(...sides)}Z")`;
      const photo = photoFrame({ width: across, height, spill, zoom: strip.zoom.get(), shift: strip.shift.get(), focusY: focus[index] });
      strip.photo.style.transform = `translate(${px(photo.x)}, ${px(photo.y)}) scale(${photo.scale.toFixed(4)})`;
      strip.veilPart.style.opacity = clamp(strip.veil.get(), 0, 1).toFixed(3);

      strip.credit.style.right = px(spill + (wide ? 15 - strip.lean : mix(mix(17, clamp((across - COLUMNS) / 2, 2, 17), apart), 14, open)));
      strip.credit.style.opacity = clamp((across - 26) / 16, 0, 1).toFixed(2);

      const scale = nameScale({ wanted: strip.name.get(), width: across, nameWidth: strip.nameWidth, open, wide });
      strip.namePart.style.transform = `translateX(-50%) scale(${scale.toFixed(4)})`;
      strip.namePart.style.color = `color-mix(in srgb, var(--tint) ${(share * 100).toFixed(1)}%, var(--limestone))`;
      strip.namePart.style.opacity = (wide ? clamp((across - 40) / 24, 0, 1) : smooth(open * 2.2 - 1)).toFixed(3);
      // Closed landscapes on a phone are too narrow for anything but a name that stands.
      strip.uprightName.style.left = `calc(50% - ${px(5.5 * apart)})`;
      strip.uprightName.style.opacity = (wide ? 0 : smooth(1 - open * 2.2) * clamp((across - 22) / 14, 0, 1)).toFixed(3);

      const { from, to } = underline({ left: x, width: across, nameWidth: strip.nameWidth, scale, open, wide });
      under.push({ left: from, right: to, share, open });

      if (index > 0) {
        bankPaths[index - 1].setAttribute("d", softPath(outlines[index]));
        bankPaths[index - 1].style.opacity = (0.5 * clamp((Math.min(across, x - edges[index - 1]) - 26) / 40, 0, 1)).toFixed(3);
      }
    });
    if (gliding) swiped = scroll.get();
    ground.tell({ wide, width, screen: size.screen, foot: top.get() + height, swiped, lines: under }, atOnce);
    // Last, because the browser has to lay out everything above before it can scroll.
    if (gliding) {
      bands.scrollLeft = swiped;
      gliding = !arrived(scroll);
    }
  }

  const observer = new ResizeObserver(() => {
    const before = size;
    measure();
    // A new font only changes the words, so whatever moves goes on. On a new screen everything simply stands where it belongs.
    if (state) aim(state, stillQuery.matches || size.width !== before.width || size.screen !== before.screen || size.wide !== before.wide);
  });
  observer.observe(screen);
  for (const { namePart } of strips) observer.observe(namePart);

  return {
    /** To call when the words above or on the landscapes have changed, before `show`. */
    measure,
    show(next: LandscapeState) {
      const first = state === null;
      if (first && !stillQuery.matches && !next.picked.includes(true)) enter(next);
      else aim(next, first || stillQuery.matches);
    },
    /** The photo of the hovered landscape follows the mouse a little. */
    follow(index: number, clientX: number) {
      if (stillQuery.matches) return;
      const x = banks[index].get();
      const across = banks[index + 1].get() - x;
      if (across > 0) go(strips[index].shift, -clamp((clientX - x) / across - 0.5, -0.5, 0.5) * FOLLOW, SPRINGS.shift);
    },
    destroy() {
      left.abort();
      observer.disconnect();
      cancelFrame(draw);
      stopSprings();
    },
  };
}

export type LandscapeDrawing = ReturnType<typeof createLandscapeDrawing>;
