import { cancelFrame, frame, type MotionValue } from "motion/react";
import { all, createWriter, one, px } from "../components/tok/parts";
import { createSprings, PIXEL, SHARE, type Spring } from "../components/tok/springs";
import { PAGE_SPRING } from "./photos-drawing";
import type { CategoryTotal, ExpenseCategory } from "../lib/api";
import type { BudgetFigure } from "../lib/budget";
import {
  type Band, bandLength, bandPaths, bandRoom, bandShares, CATEGORY_COLORS, ghostLength, POUR, pourPath, pourWay, type PourWay, SPLASH_SECONDS, splashDrops, trackPath,
} from "../lib/budget-bands";
import { BUDGET_DIGITS } from "../lib/budget-digits";
import { digitsPath, layDigits, type NumberBox, numberSize, type Ring, RING_SECONDS, ringHeight, surfaceAt, tiltFor, waterLife, waterPaths } from "../lib/budget-number";
import { numberRoom, standNumber, WIDE_QUERY } from "../lib/budget-scene";
import type { Movement } from "../lib/budget-store";

/** What the number and the bands show. `write` puts an amount into the figures of the language, with both decimals. */
export type BudgetPicture = { tripId: string; figure: BudgetFigure; plannedKm: number | null; byCategory: readonly CategoryTotal[]; write(km: number): string };
/** An amount that is being written and is not saved yet. */
export type ExpenseDraft = { category: ExpenseCategory; amountKm: number };

/** Half a fening, so that the last thing the number does is not to jump. */
const MONEY = 0.005;
const SPRINGS = {
  amount: [95, 1, MONEY], level: [58, 0.525, SHARE], tilt: [90, 0.37, SHARE], size: [90, 1, PIXEL],
  band: [62, 0.57, SHARE], ghost: [62, 0.8, PIXEL], room: [70, 0.956, PIXEL], open: [110, 0.953, PIXEL], page: PAGE_SPRING,
} as const satisfies Record<string, Spring>;

/** Speeds that swing the water, in radians a second. */
const SWING = { arrival: 0.6, other: 0.5, spent: 0.9, back: -0.7 } as const;
const RING = { landed: 14, back: 12, mouse: 3.5 } as const;
/** The entrance, in seconds: the water falls, and then the bands grow one after another. */
const ENTER = { water: 0.12, bands: 0.26, each: 0.09 } as const;
/** From then on the water stands (`waterLife`), so there is nothing left to draw. */
const CALM_SECONDS = 5;
/** The mouse touches the water again after so many pixels. */
const STIR_STEP = 26;
/** Between the two pages of a budget, what was out of sight comes from so far below, and shows on the way. */
const ARRIVE = { from: 56, fade: { duration: 420, delay: 140, easing: "ease-out", fill: "backwards" } } as const;
/** The bands begin a little under the photo, and end past the window. */
const UNDER_PHOTO = { wide: 68, phone: 28 } as const;
const PAST_WINDOW = 8;

const seconds = () => performance.now() / 1000;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type Pour = { movement: Movement; onHit(): void; since: number; hit: boolean; index: number; way: PourWay; above: number };

/**
 * Draws the number with its water, the bands and what pours between them past React, at most once a frame and only while
 * something moves. React renders the parts, which are found by `data-part`, and never touches what is set here. The bands
 * stand in the page like any other row, so everything in them is drawn from their own corner.
 */
export function createBudgetDrawing(root: HTMLElement, { still }: { still: boolean }) {
  const { value: moving, go, put, push, destroy: stopSprings } = createSprings(ask);
  const wideQuery = window.matchMedia(WIDE_QUERY);
  const left = new AbortController();
  const write = createWriter();

  const side = one<HTMLElement>(root, "side");
  const room = one<HTMLElement>(root, "room");
  const digits = all<SVGPathElement>(root, "digits");
  const water = one<SVGGElement>(root, "water");
  const [waterBack, waterFront, waterLine] = ["water-back", "water-front", "water-line"].map((part) => one<SVGPathElement>(root, part));
  const unit = one<SVGTextElement>(root, "unit");
  const pourGroup = one<SVGGElement>(root, "pour");
  const jet = one<SVGPathElement>(root, "jet");
  const jetColour = one<SVGLinearGradientElement>(root, "jet-colour");
  const drops = all<SVGCircleElement>(root, "drop");

  /** What opens by itself: the words under the number, and what each band shows below its row. */
  const slots = all<HTMLElement>(root, "slot").map((slot) => ({ slot, inside: one<HTMLElement>(slot, "inside"), height: moving(0) }));
  const bands = all<HTMLElement>(root, "band").map((band) => ({
    band,
    header: one<HTMLElement>(band, "header"),
    track: one<SVGPathElement>(band, "track"),
    ghostPart: one<SVGPathElement>(band, "ghost"),
    fill: one<SVGPathElement>(band, "fill"),
    line: one<SVGPathElement>(band, "line"),
    ink: one<HTMLElement>(band, "ink"),
    slot: slots.find(({ slot }) => slot.parentElement === band)!,
    grown: moving(0),
    share: moving(0),
    ghost: moving(0),
    /** What the track was drawn for, since it only changes when its band opens or the page gets another size. */
    tracked: "",
  }));

  const names = all<HTMLElement>(root, "name");
  const amount = moving(0);
  const level = moving(0);
  const tilt = moving(0);
  const size = moving(0);
  const full = moving(0);
  /** The way from the place on the other page: 1 there, 0 here. `way` says how far each part has to go, and `before` where it stood. */
  const travel = moving(0);
  let way = { x: 0, y: 0, start: 0, bands: bands.map(() => 0) };
  let before: { x: number; y: number; bottom: number; start: number; bands: number[] } | null = null;

  let picture: BudgetPicture | null = null;
  let draftOf: ExpenseDraft | null = null;
  /** `left` is where the rows start in the scene; `right` and `textRight` are measured from there. `side` is the height of everything but the slots. */
  let page = { wide: true, number: { width: 0, height: 0 }, row: 0, left: 0, right: 0, textRight: 0, screen: 0, side: 0, room: bandRoom({ start: 0, end: 0, name: 0, amount: 0 }, true) };
  let box: NumberBox | null = null;
  let pouring: Pour | null = null;
  let rings: { x: number; strength: number; band: number | null; since: number }[] = [];
  /** The time of the water, which stops with it. */
  let time = 0;
  let touchedAt = -CALM_SECONDS;
  let drawnAt = 0;
  let stirredAt = -Infinity;
  let laid = "";

  function ask() {
    frame.render(draw);
  }

  function touch() {
    if (still) return;
    touchedAt = seconds();
    ask();
  }

  /* ---------- What the page decides ---------- */

  /** Reads the widths and heights that the page gives. Never in a frame, since that would lay the page out once more. */
  function measure() {
    const wide = wideQuery.matches;
    const from = UNDER_PHOTO[wide ? "wide" : "phone"];
    const longest = (part: string) => Math.max(0, ...all<HTMLElement>(root, part).map((element) => element.offsetWidth));
    const across = bands[0].header.offsetWidth;
    const start = bands[0].band.getBoundingClientRect().left - root.getBoundingClientRect().left;
    page = {
      wide,
      number: { width: room.clientWidth, height: room.clientHeight },
      row: bands[0].header.offsetHeight,
      left: start,
      right: root.clientWidth - start + PAST_WINDOW,
      textRight: across,
      screen: window.innerHeight,
      side: side.offsetHeight - slots.reduce((sum, { slot }) => sum + slot.offsetHeight, 0),
      room: bandRoom({ start: from, end: from + across, name: longest("name"), amount: longest("amount") }, wide),
    };
  }

  function arrange(atOnce: boolean) {
    for (const { slot, inside, height } of slots) go(height, slot.hasAttribute("data-open") ? inside.offsetHeight : 0, SPRINGS.open, atOnce || still);
    go(full, page.room.full, SPRINGS.room, atOnce || still);
  }

  function resize() {
    const before = page;
    measure();
    arrange(before.right !== page.right || before.wide !== page.wide);
    aimGhosts();
    ask();
  }

  /* ---------- What the budget decides ---------- */

  function aim(next: BudgetPicture, atOnce: boolean) {
    picture = next;
    go(amount, next.figure.amountKm, SPRINGS.amount, atOnce);
    go(level, next.figure.level, SPRINGS.level, atOnce);
    bandShares(next.byCategory).forEach(({ grown, share }, index) => {
      go(bands[index].grown, grown, SPRINGS.band, atOnce);
      go(bands[index].share, share, SPRINGS.band, atOnce);
    });
  }

  /** The first time: the number counts down from the plan while its water falls, and the bands grow out of the photo. */
  function enter(next: BudgetPicture) {
    aim(next, true);
    const from = (value: MotionValue<number>, start: number, spring: Spring, delay: number) => {
      const to = value.get();
      put(value, start);
      go(value, to, spring, false, delay);
    };
    const { kind } = next.figure;
    const planned = kind === "left" || kind === "spent" ? next.plannedKm ?? 0 : 0;
    from(amount, planned, SPRINGS.amount, ENTER.water);
    if (planned > 0) from(level, 1, SPRINGS.level, ENTER.water);
    bands.forEach(({ grown, share }, index) => {
      for (const value of [grown, share]) from(value, 0, SPRINGS.band, ENTER.bands + index * ENTER.each);
    });
    push(tilt, SWING.arrival, SPRINGS.tilt);
  }

  function aimGhosts() {
    const shown = pouring && !pouring.hit && pouring.movement.direction === "in" ? pouring.movement : draftOf;
    bands.forEach(({ ghost }, index) => {
      const total = picture?.byCategory[index];
      const longer = shown && picture && total && shown.category === total.category
        ? ghostLength(picture.byCategory, shown.category, shown.amountKm, page.room) - bandLength(bandShares(picture.byCategory)[index], page.room)
        : 0;
      go(ghost, longer, SPRINGS.ghost, still);
    });
  }

  /* ---------- Every frame ---------- */

  function drawNumber(ringsNow: readonly Ring[]) {
    if (!picture) return;
    const text = picture.write(Math.max(0, amount.get()));
    const wanted = numberSize(text, BUDGET_DIGITS, numberRoom(page.number, page.wide));
    if (size.get() === 0) put(size, wanted);
    go(size, wanted, SPRINGS.size, still);
    box = standNumber(page.number, size.get(), layDigits(text, BUDGET_DIGITS).width, page.wide);
    box = { ...box, x: box.x + way.x * travel.get(), y: box.y + way.y * travel.get() };

    const { x, y, size: type } = box;
    if (text !== laid) {
      laid = text;
      const outline = digitsPath(text, BUDGET_DIGITS);
      for (const digit of digits) write(digit, "d", outline);
    }
    for (const digit of digits) write(digit, "transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(type / BUDGET_DIGITS.units).toFixed(5)})`);
    write(unit, "x", (x + box.width + 0.07 * type).toFixed(1));
    write(unit, "y", y.toFixed(1));
    write(unit, "font-size", px(clamp(0.2 * type, 26, 50)));

    const paths = waterPaths(box, { level: level.get(), tilt: tilt.get(), time }, ringsNow);
    write(water, "display", paths ? "inline" : "none");
    if (!paths) return;
    write(waterBack, "d", paths.back);
    write(waterFront, "d", paths.front);
    write(waterLine, "d", paths.line);
  }

  const roomNow = () => ({ ...page.room, full: full.get() });
  /** From the left edge of the bands, which is a little under the photo. */
  const endOf = (index: number) => bandLength({ grown: bands[index].grown.get(), share: bands[index].share.get() }, roomNow());
  const bandAt = (index: number): Band => ({
    index, left: way.start * travel.get() - UNDER_PHOTO[page.wide ? "wide" : "phone"], right: page.right, top: 0, height: page.row, open: bands[index].slot.height.get(),
  });

  function drawBands(ringsNow: readonly Ring[]) {
    const aside = way.start * travel.get();
    for (const name of names) write(name, "transform", aside ? `translateX(${px(aside)})` : "none");
    bands.forEach((own, index) => {
      const { band: row, track, fill, line, ink, ghostPart, ghost } = own;
      const lower = way.bands[index] * travel.get();
      write(row, "transform", lower ? `translateY(${px(lower)})` : "none");
      const band = bandAt(index);
      const tracked = `${band.left.toFixed(1)} ${band.right} ${band.height} ${band.open.toFixed(1)}`;
      if (tracked !== own.tracked) {
        own.tracked = tracked;
        write(track, "d", trackPath(band));
      }
      const end = band.left + endOf(index);
      const seen = end > band.left + 2;
      const paths = seen ? bandPaths(band, end, time, ringHeight(end, index, ringsNow)) : null;
      write(fill, "d", paths?.fill ?? "");
      write(line, "d", paths?.line ?? "");
      write(ink, "clip-path", `inset(0 ${px(Math.max(0, page.textRight - (seen ? end + 4 : 0)))} 0 0)`);
      const longer = ghost.get();
      write(ghostPart, "d", longer > 0.5 ? bandPaths({ ...band, left: seen ? end - 8 : band.left }, end + longer, time, 0).fill : "");
    });
  }

  function drawPour() {
    if (!pouring) return;
    const { movement: { direction, amountKm, category }, since, index, way, above } = pouring;
    const now = seconds() - since;
    // A band above that opens or closes in the meantime takes this one along.
    const moved = heightAbove(index) - above;
    const path = pourPath({ ...way, bottom: way.bottom + moved, amountKm, wide: page.wide }, now, direction === "back");
    write(pourGroup, "display", "inline");
    write(jet, "d", path ?? "");
    const splash = direction === "in" && now > POUR.hit ? splashDrops(now - POUR.hit) : [];
    drops.forEach((drop, at) => {
      const one = splash[at];
      write(drop, "display", one ? "inline" : "none");
      if (!one) return;
      write(drop, "cx", (way.x + one.x).toFixed(1));
      write(drop, "cy", (way.bottom + moved - 0.45 * page.row + 4 + one.y).toFixed(1));
      write(drop, "r", Math.max(0, one.r).toFixed(1));
    });
    if (!pouring.hit && now >= POUR.hit) land();
    if (now >= Math.max(POUR.over, POUR.hit + SPLASH_SECONDS)) return stopPouring();
    // Set once for every pour, but here, where the colours are at hand.
    write(jetColour, "y1", way.top.toFixed(1));
    write(jetColour, "y2", (way.bottom + moved).toFixed(1));
    write(jetColour.lastElementChild as SVGElement, "stop-color", CATEGORY_COLORS[category].fill);
    for (const drop of drops) write(drop, "fill", CATEGORY_COLORS[category].light);
  }

  function stopPouring() {
    land();
    write(pourGroup, "display", "none");
    pouring = null;
  }

  function land() {
    if (!pouring || pouring.hit) return;
    pouring.hit = true;
    const { movement: { direction }, index, way, onHit } = pouring;
    if (direction === "in") rings.push({ x: way.x - page.left, strength: RING.landed, band: index, since: seconds() });
    else if (box) rings.push({ x: box.x + box.width / 2, strength: RING.back, band: null, since: seconds() });
    aimGhosts();
    onHit();
  }

  const heightAbove = (index: number) => slots.slice(0, slots.indexOf(bands[index].slot)).reduce((sum, { height }) => sum + height.get(), 0);

  function draw() {
    const now = seconds();
    const quiet = now - touchedAt;
    if (!still) time += Math.min(0.05, now - drawnAt) * waterLife(quiet);
    drawnAt = now;
    rings = rings.filter(({ since }) => now - since < RING_SECONDS);
    const ringsNow = rings.map(({ since, ...ring }): Ring => ({ ...ring, age: now - since }));

    for (const { slot, height } of slots) write(slot, "height", px(Math.max(0, height.get())));
    // Beside a long list the budget stays in sight, and one that is higher than the window with its foot.
    write(side, "top", px(Math.min(0, page.screen - page.side - slots.reduce((sum, { height }) => sum + Math.max(0, height.get()), 0))));
    drawNumber(ringsNow);
    drawBands(ringsNow);
    drawPour();
    if (!still && (quiet < CALM_SECONDS || rings.length > 0 || pouring)) ask();
  }

  /* ---------- The mouse ---------- */

  let stirredX = 0;
  /** The mouse goes over the digits, or over the end of a band. */
  function stir(clientX: number, clientY: number) {
    if (still || !box || (Math.abs(clientX - stirredX) < STIR_STEP && seconds() - stirredAt < 1)) return;
    const number = room.getBoundingClientRect();
    const x = clientX - number.left;
    if (x > box.x && x < box.x + box.width && clientY > number.top && clientY < number.bottom) return ripple(x, null);
    bands.forEach(({ header }, index) => {
      const row = header.getBoundingClientRect();
      const end = bandAt(index).left + endOf(index);
      if (clientY > row.top && clientY < row.bottom && Math.abs(clientX - row.left - end) < 40) ripple(end, index);
    });

    function ripple(at: number, band: number | null) {
      stirredX = clientX;
      stirredAt = seconds();
      rings.push({ x: at, strength: RING.mouse, band, since: seconds() });
      touch();
    }
  }
  root.addEventListener("pointermove", (event) => { if (event.pointerType === "mouse") stir(event.clientX, event.clientY); }, { passive: true, signal: left.signal });

  /** Sets everything off from where it stood on the other page. */
  function setOff() {
    if (!before) return;
    const now = standsAt();
    const hidden = before.bottom < 0 || before.y > window.innerHeight;
    way = hidden
      ? { x: 0, y: ARRIVE.from, start: 0, bands: bands.map(() => ARRIVE.from) }
      : { x: before.x - now.x, y: before.y - now.y, start: before.start - now.start, bands: before.bands.map((top, index) => top - now.bands[index]) };
    before = null;
    put(travel, still ? 0 : 1);
    go(travel, 0, SPRINGS.page, still);
    if (hidden && !still) for (const part of [room, ...bands.map(({ band }) => band)]) part.animate([{ opacity: 0 }, { opacity: 1 }], ARRIVE.fade);
  }

  /** Where the number and the bands are on the screen, on their way as well. */
  function standsAt() {
    const share = travel.get();
    const { left: x, top: y, bottom } = room.getBoundingClientRect();
    const rows = bands.map(({ band }) => band.getBoundingClientRect());
    return { x: x + way.x * share, y: y + way.y * share, bottom: bottom + way.y * share, start: rows[0].left + way.start * share, bands: rows.map(({ top }) => top) };
  }

  let width = 0;
  const observer = new ResizeObserver((changed) => {
    // A band that opens makes the scene higher in every frame, which changes nothing here.
    if (changed.every(({ target }) => target === root) && root.clientWidth === width) return;
    width = root.clientWidth;
    resize();
  });
  for (const element of [root, room, bands[0].header, ...slots.map(({ inside }) => inside)]) observer.observe(element);
  // Every name and amount, because a font that comes late changes their widths.
  for (const element of [...all(root, "name"), ...all(root, "amount")]) observer.observe(element);
  measure();
  arrange(true);
  draw();

  return {
    /** To call before the page turns into the other one: from here the number and the bands go to their new places. */
    leave() {
      before = standsAt();
    },
    /** To call after the page has shown the same budget, so that its amounts can be measured. */
    show(next: BudgetPicture) {
      const first = picture === null;
      if (picture && picture.tripId !== next.tripId) {
        if (pouring) stopPouring();
        push(tilt, SWING.other, SPRINGS.tilt);
      }
      if (before) {
        for (const { band } of bands) write(band, "transform", "none");
        put(travel, 0);
        setOff();
      }
      measure();
      if (first && !still) enter(next);
      else aim(next, first || still);
      arrange(first);
      aimGhosts();
      touch();
      if (first) {
        cancelFrame(draw);
        draw();
      } else ask();
    },
    /** While an amount is being written, the water leans towards it and its band shows how far it would go. */
    draft(next: ExpenseDraft | null) {
      draftOf = next;
      go(tilt, next ? tiltFor(next.amountKm) : 0, SPRINGS.tilt, still);
      aimGhosts();
      touch();
    },
    /** Money goes into a category or comes back. `onHit` is when it gets there: the budget on the page changes then. */
    pour(movement: Movement, onHit: () => void) {
      if (pouring && !pouring.hit) land();
      const index = picture?.byCategory.findIndex(({ category }) => category === movement.category) ?? -1;
      if (still || !box || index < 0) return onHit();
      const corner = root.getBoundingClientRect();
      const number = room.getBoundingClientRect();
      const { band } = bands[index];
      const row = band.getBoundingClientRect();
      const x = number.left - corner.left;
      const y = number.top - corner.top;
      const inScene: NumberBox = { ...box, x: box.x + x, y: box.y + y };
      const from = row.left - corner.left - UNDER_PHOTO[page.wide ? "wide" : "phone"];
      // The first expense of a category has no colour yet to fall into: it comes just as the water does.
      const end = from + Math.max(endOf(index), page.room.name);
      const surface = surfaceAt(inScene.x + inScene.width / 2, inScene, { level: level.get(), tilt: 0, time });
      const way = pourWay(inScene, surface, { ...bandAt(index), top: row.top - corner.top }, end);
      pouring = { movement, onHit, since: seconds(), hit: false, index, way, above: heightAbove(index) };
      push(tilt, movement.direction === "in" ? SWING.spent : SWING.back, SPRINGS.tilt);
      aimGhosts();
      touch();
    },
    /** From where to where on the screen a form will stand once everything has opened: that of a band, or the plan under the number. */
    placeOf(category: ExpenseCategory | null) {
      const index = picture?.byCategory.findIndex((total) => total.category === category) ?? -1;
      if (index < 0) return { top: one(root, "title").getBoundingClientRect().top, bottom: slots[0].slot.getBoundingClientRect().top + slots[0].inside.offsetHeight };
      const { band, slot } = bands[index];
      const settled = slots.slice(0, slots.indexOf(slot)).reduce((sum, { slot: above, inside }) => sum + (above.hasAttribute("data-open") ? inside.offsetHeight : 0), 0);
      const top = band.getBoundingClientRect().top + settled - heightAbove(index);
      return { top, bottom: top + page.row + slot.inside.offsetHeight };
    },
    resize,
    stir,
    destroy() {
      if (pouring && !pouring.hit) pouring.onHit();
      left.abort();
      observer.disconnect();
      cancelFrame(draw);
      stopSprings();
    },
  };
}

export type BudgetDrawing = ReturnType<typeof createBudgetDrawing>;
