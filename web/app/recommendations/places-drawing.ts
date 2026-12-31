import { animate, cancelFrame, frame } from "motion/react";
import { nextHeaderState } from "../lib/header-state";
import { mix, smooth, softPath } from "../lib/landscape-strips";
import {
  CREDIT_RIGHT, creditSpot, LIST_INSET, nameScales, nameSpacing, nameTop, neededHeight, phonePlace, phoneSize, PICTURE_SPILL, pictureTop, placesSize, rowHeights, rowOutline, TAGS_GAP, wipeOutline, wordsTop,
} from "../lib/places-layout";
import {
  type Bed, bedWidth, CALM, type Course, LINE_Y, listShore, type PhoneCourse, phoneCourses, phoneLead, photoOutline, ribbon, ribbonCourses, riverbed, seenRuns, type Water,
} from "../lib/ribbon-paths";
import type { Ground, GroundStore } from "./ground";
import { all, one, px } from "../components/tok/parts";
import { drawPhoneRibbon, drawPhoneRow } from "./phone-places";
import { type LayerParts, layerParts, ribbonParts, type RowParts, rowParts } from "./place-parts";
import { createSprings, PIXEL, SHARE, type Spring } from "../components/tok/springs";

export type PlacesState = {
  /** From the first row; those that are on their way out come last. */
  rows: readonly {
    id: string;
    leaving: boolean;
    /** The picked landscapes that the place answers, by their number. */
    hits: readonly number[];
  }[];
  open: string | null;
  /** The first answer is on its way. Its room is kept free, so that nothing jumps when it comes. */
  waiting: boolean;
};

type Place = PlacesState["rows"][number];

type Heard = {
  /** A row has closed, and a photo covers those under it, or has faded: React can take them away. */
  onRowGone: (id: string) => void;
  onCovered: (key: number) => void;
  onFaded: () => void;
};

const SPRINGS = {
  row: [105, 0.95, PIXEL], bring: [105, 0.95, SHARE], open: [80, 1, SHARE], seen: [120, 1, SHARE], near: [130, 0.9, SHARE],
  flow: [26, 1, SHARE], ebb: [52, 1, SHARE], turn: [700, 1, SHARE], lane: [90, 1, SHARE], lanes: [70, 1, SHARE], corner: [50, 1, SHARE], fade: [120, 1, SHARE], wipe: [26, 1, SHARE],
} as const satisfies Record<string, Spring>;

/** The words of a row end this far before the ribbons. */
const RIGHT = 22;
/** So little of a ribbon is left that it can begin somewhere else. */
const DRY = 0.02;
/** Seconds until a ribbon sets off. On a phone the rows move first, and one that ran dry before has already waited a little. */
const SETS_OFF = { wide: 0.16, phone: 0.34, again: 0.2 } as const;
/** Room for as many ribbons is always kept free beside the words, so that they break the same in every place. */
const LANES = 3;
/** Beside a computer the credit of a row stands this far above its foot, or this far under its top; two lines are about so tall. */
const CREDIT = { low: 17, up: 20, tall: 26 } as const;
/** The bank of the list bends by up to this much into the rows. */
const SWAY = 11;
/** Over this much above the foot of the photo the ribbons fade into the night, and this much night follows. */
const MOUTH = 150;
const AFTER = 36;
/** The photo reaches this far past its own box, where its bank bends. */
const PHOTO_SPILL = { left: 70, top: 24 } as const;
/** How strong the water moves after a pick and after a place was opened, and for how many seconds. */
const SWELL = { pick: 6, open: 5, lasts: 2.4 } as const;
/**
 * On a phone an opened place stops this far under the top of the screen: right under the header, or higher up when that hides on
 * the way down. The first one leaves the lines of the landscapes in sight.
 */
const STOPS = { first: 150, other: 70, high: 14 } as const;
/** About as tall are the words of a place on a phone that nobody has seen yet. */
const WORDS = 220;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const sum = (numbers: readonly number[]) => numbers.reduce((total, number) => total + number, 0);
const path = (value: string) => `path("${value}Z")`;
/** How far a row reaches where its credit stands. */
const creditShore = ({ up, y, height }: { up: boolean; y: number; height: number }, shore: (y: number) => number) =>
  Math.min(...(up ? [y + CREDIT.up, y + CREDIT.up + CREDIT.tall] : [y + height - CREDIT.low - CREDIT.tall, y + height - CREDIT.low]).map(shore));

/**
 * Draws the places under the landscapes past React: the rows of the list, the large photo of the open one, and the ribbons that
 * flow to it from the names of the landscapes. All of it hangs on the end of the landscapes, so y begins there. The section
 * itself gets its final height at once. What looks different on a phone, where the photo is in the row itself, is in
 * phone-places.ts.
 */
export function createPlacesDrawing(root: HTMLElement, ground: GroundStore, { onRowGone, onCovered, onFaded }: Heard) {
  const below = one<HTMLElement>(root, "below");
  const list = one<HTMLElement>(root, "rows");
  const photo = one<HTMLElement>(root, "photo");
  const shape = one<HTMLElement>(root, "shore");
  const mouths = all<SVGLinearGradientElement>(root, "mouth");
  /** Something of the places moves, not only the landscapes above them. */
  let stirred = true;
  const { value: moving, go, put, arrived, forget, destroy: stopSprings } = createSprings(() => { stirred = true; frame.postRender(draw); });

  const ribbons = all<SVGPathElement>(root, "ribbon").map((line) => ribbonParts(line, moving));
  const lanes = moving(0);
  const corner = moving(0);
  const ripple = moving(0);
  const pictured = moving(0);
  /** How many rows there are: the last one ends in the night, like the photo beside it. */
  const count = moving(0);
  const rows = new Map<string, RowParts>();
  const layers = new Map<number, LayerParts>();

  const stillQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const left = new AbortController();
  let state: PlacesState | null = null;
  let size = placesSize({ width: 1440, screen: 900 });
  let phone = phoneSize({ width: 390, screen: 800 });
  /** For which of the two the rows were drawn last. */
  let drawnWide = true;
  let bed: Bed = riverbed(1440, size.height);
  let near: string | null = null;
  /** On a phone: the row that was just opened comes from where it stood on the screen (`from`) up to its top (`stop`). */
  let brought: { row: RowParts; page: number; from: number; stop: number | null } | null = null;
  const bringing = moving(0);
  /** What the water was last stirred for. */
  let stirredFor = { rest: ground.rest(), open: null as string | null };

  const observer = new ResizeObserver(() => {
    if ([...rows.values()].some(({ words, wordsHeight }) => words.offsetHeight !== wordsHeight)) follow(stillQuery.matches);
  });
  // A photo tells its proportions once it is there. The event does not bubble, so it is met on its way down.
  list.addEventListener("load", () => {
    for (const row of rows.values()) row.aspect = aspectOf(row);
    stirred = true;
    frame.postRender(draw);
  }, { capture: true, signal: left.signal });
  // The letters of the first places may only be asked for when these are there, so `fonts.ready` would be too early.
  document.fonts.addEventListener("loadingdone", () => follow(stillQuery.matches), { signal: left.signal });
  // Whoever scrolls on their own goes where they want to.
  for (const event of ["wheel", "touchstart", "keydown"]) window.addEventListener(event, () => { brought = null; }, { passive: true, signal: left.signal });

  function aspectOf({ picture, aspect }: RowParts): number {
    const photo = picture.querySelector("img");
    return photo && photo.naturalWidth > 0 ? photo.naturalWidth / photo.naturalHeight : aspect;
  }

  /** Finds the rows and the photos that React has added, and lets go of those it has taken away. */
  function collect() {
    const items = new Map(all<HTMLElement>(root, "place").map((item) => [item.dataset.id!, item]));
    for (const [id, row] of rows) if (items.get(id) !== row.item) {
      observer.unobserve(row.words);
      forget(row.y, row.height, row.slot, row.open, row.seen, row.near, row.lead);
      rows.delete(id);
    }
    for (const [id, item] of items) if (!rows.has(id)) {
      const row = rowParts(item, moving);
      rows.set(id, row);
      observer.observe(row.words);
    }
    const photos = new Map(all<HTMLElement>(root, "layer").map((layer) => [Number(layer.dataset.key), layer]));
    for (const [key, { layer, wipe }] of layers) if (photos.get(key) !== layer) {
      forget(wipe);
      layers.delete(key);
    }
    for (const [key, layer] of photos) if (!layers.has(key)) layers.set(key, layerParts(layer, moving));
  }

  /** Reads what the page and the words decide: first all that is written, then all that is read. */
  function measure({ wide, width, screen }: Ground) {
    if (wide !== drawnWide) {
      // What was set beside a computer would stay on a phone, and the other way round.
      for (const { item, strip, picture, shade, credit, name, tags, words } of rows.values()) for (const part of [item, strip, picture, shade, credit, name, tags, words]) part.removeAttribute("style");
      drawnWide = wide;
    }
    size = placesSize({ width, screen });
    phone = phoneSize({ width, screen });
    const letters = wide ? size : phone;
    const guess = riverbed(width, size.height);
    const { bank } = guess;
    const gutter = parseFloat(getComputedStyle(list).paddingLeft);
    below.style.setProperty("--name", px(letters.name));
    below.style.setProperty("--picture", px(bank + 10));
    below.style.setProperty("--strip", px(phone.photo + 2 * PICTURE_SPILL));
    const rooms = new Map((state?.rows ?? []).map(({ id, hits }) => [id, wide ? bank - bedWidth(Math.max(LANES, hits.length)) - gutter - RIGHT : width - 2 * gutter]));
    for (const [id, { item, credit, name }] of rows) {
      item.style.setProperty("--room", px(rooms.get(id) ?? 0));
      credit.removeAttribute("data-breaks");
      // An open name is measured, whether the row is open or not.
      name.style.letterSpacing = `${nameSpacing(1)}em`;
    }
    // Where the browser makes all text larger, the words grow. The names are large already and are drawn into their room.
    const [sample] = rows.values();
    const enlarged = sample ? parseFloat(getComputedStyle(sample.name).fontSize) / letters.name : 1;
    if (Math.abs(enlarged - 1) > 0.01) below.style.setProperty("--name", px(letters.name / enlarged));
    // At worst: with ribbons that come from the left over the first row, and with the deepest bend in the others.
    const first = { y: guess.top + LIST_INSET, height: size.closed };
    const over = (y: number) => listShore(y, LANES, 1, guess, CALM);
    const calm = wide ? bank - bedWidth(LANES) - SWAY : width;
    const credits = Array.from(rows, ([id, row]) => {
      const across = wide && id === state?.rows[0]?.id ? { up: creditShore({ ...first, up: true }, over), low: creditShore({ ...first, up: false }, over) } : { up: calm, low: calm };
      row.wordsHeight = row.words.offsetHeight;
      row.tagsHeight = row.tags.offsetHeight;
      row.aspect = aspectOf(row);
      row.scales = nameScales({ ...letters, natural: row.name.offsetWidth, letters: row.name.textContent.length, room: rooms.get(id) ?? 0 });
      const credit = row.credit.offsetWidth;
      return { credit, ...creditSpot({ across, gutter, name: row.scales.width, tags: row.tags.offsetWidth, credit }) };
    });
    [...rows.values()].forEach((row, index) => {
      const { credit, up, room } = credits[index];
      row.up = up;
      row.credit.toggleAttribute("data-up", up);
      row.credit.toggleAttribute("data-breaks", credit > room);
      row.credit.style.setProperty("--room", px(room));
    });
  }

  type Laid = {
    /** Where the first row begins, how tall they all are, and where the last one or the photo ends. */
    top: number; heights: number[]; foot: number;
  };

  /** Beside a computer the list is as tall as the photo, and the photo as tall as the words of any place need it. */
  function layWide(staying: readonly Place[], openAt: number, nearAt: number, { width }: Ground, atOnce: boolean): Laid {
    const needed = Math.max(0, ...staying.map(({ id }) => {
      const { scales, wordsHeight } = rows.get(id)!;
      return neededHeight({ size, nameHeight: size.name * scales.open, words: wordsHeight });
    }));
    const asked = { ...size, count: staying.length, open: openAt, needed };
    const tall = staying.length > 0 ? LIST_INSET + sum(rowHeights({ ...asked, near: null })) : size.height;
    bed = riverbed(width, tall);

    go(count, staying.length, SPRINGS.row, atOnce);
    go(pictured, staying.length > 0 ? 1 : 0, SPRINGS.seen, atOnce);
    photo.style.top = px(bed.top - PHOTO_SPILL.top);
    photo.style.left = px(bed.bank - PHOTO_SPILL.left);
    photo.style.height = px(tall + PHOTO_SPILL.top);
    for (const layer of layers.values()) {
      go(layer.wipe, 1, SPRINGS.wipe, atOnce, layer.fresh ? 0.12 : 0);
      layer.fresh = false;
    }
    for (const dot of all<SVGElement>(root, "dot")) dot.dataset.look = dot.dataset.id === state!.open ? "open" : dot.dataset.id === near ? "near" : "";
    return { top: bed.top + LIST_INSET, heights: rowHeights({ ...asked, near: nearAt < 0 ? null : nearAt }), foot: bed.top + tall };
  }

  /** On a phone the open row holds everything itself, right under the landscapes when it is the first one. */
  function layPhone(staying: readonly Place[], openAt: number, atOnce: boolean): Laid {
    const heights = staying.map(({ id, hits }, slot) => {
      const row = rows.get(id)!;
      const lead = phoneLead({ first: slot === 0, lanes: hits.length });
      if (row.fresh) put(row.lead, lead);
      go(row.lead, lead, SPRINGS.row, atOnce);
      return slot === openAt ? phonePlace({ size: phone, lead, nameHeight: phone.name * row.scales.open, words: row.wordsHeight }).height : phone.closed;
    });
    const coming = phonePlace({ size: phone, lead: phoneLead({ first: true, lanes: 0 }), nameHeight: phone.name, words: WORDS }).height + 4 * phone.closed;
    return { top: 0, heights, foot: staying.length > 0 ? sum(heights) : coming };
  }

  /** Sends everything to where it belongs. */
  function aim(now: Ground, atOnce: boolean) {
    if (!state) return;
    const staying = state.rows.filter(({ leaving }) => !leaving);
    const openAt = Math.max(0, staying.findIndex(({ id }) => id === state!.open));
    const nearAt = staying.findIndex(({ id }) => id === near);
    const { top, heights, foot } = now.wide ? layWide(staying, openAt, nearAt, now, atOnce) : layPhone(staying, openAt, atOnce);
    root.style.height = state.rows.length > 0 || state.waiting ? px(foot + AFTER) : "";

    let y = top;
    heights.forEach((height, slot) => {
      const row = rows.get(staying[slot].id)!;
      const open = slot === openAt ? 1 : 0;
      if (row.fresh) {
        put(row.y, y);
        put(row.height, 0);
        put(row.slot, slot);
        put(row.open, open);
      }
      go(row.y, y, SPRINGS.row, atOnce);
      go(row.height, height, SPRINGS.row, atOnce);
      go(row.slot, slot, SPRINGS.row, atOnce);
      go(row.open, open, SPRINGS.open, atOnce);
      go(row.seen, 1, SPRINGS.seen, atOnce, row.fresh ? 0.12 + slot * 0.05 : 0);
      go(row.near, slot === nearAt && !open ? 1 : 0, SPRINGS.near, atOnce);
      Object.assign(row, { fresh: false, leaving: false, told: false, to: y });
      y += height;
    });
    for (const { id, leaving } of state.rows) if (leaving) {
      const row = rows.get(id)!;
      row.leaving = true;
      for (const value of [row.seen, row.near, row.open]) go(value, 0, SPRINGS.seen, atOnce);
      go(row.height, 0, SPRINGS.row, atOnce);
    }

    // Beside a computer the ribbons end in the night, like the photo. On a phone they run off the page.
    for (const mouth of mouths) {
      mouth.setAttribute("y1", (now.wide ? foot - MOUTH : 1e5).toFixed());
      mouth.setAttribute("y2", (now.wide ? foot : 2e5).toFixed());
    }
    const hits = staying[openAt]?.hits ?? [];
    const nearHits = nearAt >= 0 && nearAt !== openAt ? staying[nearAt].hits : null;
    const edges = ground.rest();
    const courses = now.wide ? ribbonCourses({ hits, edges, bed }) : phoneCourses({ hits, first: openAt === 0, edges, width: now.width });
    aimRibbons(courses, now.wide ? null : staying[openAt]?.id ?? null, (strip) => nearHits !== null && !nearHits.includes(strip), atOnce);
    stirred = true;
  }

  /**
   * One ribbon for every picked landscape that the open place answers. `pale` are those that the place under the mouse does not
   * answer. On a phone they flow to that one `place`; beside a computer to the photo, which is always the same.
   */
  function aimRibbons(courses: readonly (Course | PhoneCourse)[], place: string | null, pale: (strip: number) => boolean, atOnce: boolean) {
    go(lanes, courses.length, SPRINGS.lanes, atOnce);
    go(corner, courses.some(({ from }) => from === "left") ? 1 : 0, SPRINGS.corner, atOnce);
    ribbons.forEach((ribbon, index) => {
      const course = courses.find(({ strip }) => strip === index);
      go(ribbon.fade, course && pale(index) ? 0.22 : 1, SPRINGS.fade, atOnce);
      const dry = ribbon.flow.get() < DRY;
      const turned = ribbon.turning && dry;
      const elsewhere = course !== undefined && (course.from !== ribbon.from || place !== ribbon.place);
      ribbon.turning = elsewhere && !dry && !atOnce;
      if (!course || ribbon.turning) {
        go(ribbon.flow, 0, ribbon.turning ? SPRINGS.turn : SPRINGS.ebb, atOnce);
        return;
      }
      if (dry || elsewhere) {
        put(ribbon.flow, 0);
        put(ribbon.lane, course.lane);
        put(ribbon.rank, course.rank);
      }
      ribbon.from = course.from;
      ribbon.place = place;
      go(ribbon.lane, course.lane, SPRINGS.lane, atOnce);
      go(ribbon.rank, course.rank, SPRINGS.lane, atOnce);
      const waits = place === null ? (turned ? 0 : SETS_OFF.wide) : turned ? SETS_OFF.again : SETS_OFF.phone;
      go(ribbon.flow, 1, SPRINGS.flow, atOnce, dry ? waits : 0);
    });
  }

  /** The water swells after a pick and after a place was opened, and lies still again. On a phone it only flows. */
  function stir() {
    const rest = ground.rest();
    const picked = rest.some((edge, index) => edge !== stirredFor.rest[index]);
    const opened = state!.open !== stirredFor.open && state!.open !== null;
    if ((picked || opened) && ground.get()?.wide) animate(ripple, [null, picked ? SWELL.pick : SWELL.open, 0], { duration: SWELL.lasts, times: [0, 0.12, 1], ease: ["easeOut", "easeOut"] });
    stirredFor = { rest, open: state!.open };
  }

  const draw = () => paint();
  function drawNow() {
    cancelFrame(draw);
    paint();
  }

  function paint() {
    const now = ground.get();
    if (!now || !state) return;
    if (ribbons.some(({ turning, flow }) => turning && flow.get() < DRY)) aim(now, false);
    const water: Water = { ripple: ripple.get(), time: performance.now() / 1000 };
    below.style.transform = `translateY(${px(now.foot)})`;
    if (stirred) {
      drawRows(now, water);
      if (now.wide) drawPhoto(now.width, water);
      stirred = false;
    }
    if (now.wide) drawRibbons(now, water);
    else ribbons.forEach((ribbon, index) => drawPhoneRibbon(ribbon, { ground: now, index, row: rows.get(ribbon.place ?? ""), lent: ground.lent()[index] }));
    if (brought && brought.stop !== null) {
      // Last, because the browser has to lay out everything above before it can scroll.
      window.scrollTo(0, brought.page + now.foot + brought.row.y.get() - mix(brought.from, brought.stop, bringing.get()));
      if (arrived(bringing)) brought = null;
    }
  }

  function drawRows({ wide, width }: Ground, water: Water) {
    const beds = lanes.get();
    const cornered = corner.get();
    const shore = (y: number) => listShore(y, beds, cornered, bed, water);
    const across = wide ? bed.bank - bedWidth(beds) : width;
    const picture = (bed.bank + 10) / 1.5;

    for (const [id, row] of rows) {
      const seen = clamp(row.seen.get(), 0, 1);
      row.item.style.visibility = seen < 0.004 ? "hidden" : "";
      if (seen < 0.004) {
        if (row.leaving && !row.told) {
          row.told = true;
          onRowGone(id);
        }
        continue;
      }
      const y = row.y.get();
      const height = Math.max(0, row.height.get());
      const open = clamp(row.open.get(), 0, 1);
      const nearer = clamp(row.near.get(), 0, 1) * (1 - open);
      row.item.style.transform = `translateY(${px(y)})`;
      row.item.style.width = px(across);
      row.item.style.height = px(height);
      row.item.style.opacity = seen.toFixed(3);
      if (!wide) {
        drawPhoneRow(row, { size: phone, width, height, open, nearer });
        continue;
      }

      const outline = rowOutline({ slot: row.slot.get(), y, height, open, shore });
      row.strip.style.visibility = row.credit.style.visibility = outline ? "" : "hidden";
      if (outline) {
        row.strip.style.width = px(bed.bank + 14);
        row.strip.style.height = px(height + 2 * PICTURE_SPILL);
        row.strip.style.clipPath = path(softPath(...outline));
        const focusY = Number(row.picture.dataset.focus);
        row.picture.style.transform = `translateY(${px(pictureTop({ picture, height, focusY }))}) scale(${(1 + 0.05 * nearer).toFixed(4)})`;
        row.shade.style.transform = `translateX(${px(-70 * nearer)})`;
        row.shade.style.opacity = (1 - 0.12 * nearer).toFixed(3);
        const end = clamp(row.slot.get() + 2 - count.get(), 0, 1);
        row.strip.style.maskImage = end > 0.01 ? `linear-gradient(#000 20%, rgb(0 0 0 / ${(1 - end).toFixed(3)}) 94%)` : "";
        row.credit.style.right = px(across - creditShore({ up: row.up, y, height }, shore) + CREDIT_RIGHT);
        row.credit.style.opacity = clamp(1 - open * 3, 0, 1).toFixed(3);
      }

      const small = size.name * row.scales.closed;
      const top = nameTop({ height, small, tags: row.tagsHeight, open });
      const pull = 9 * nearer;
      const scale = mix(row.scales.closed, row.scales.open, smooth(open));
      row.name.style.transform = `translate(${px(pull - 2)}, ${px(top)}) scale(${scale.toFixed(4)})`;
      row.name.style.letterSpacing = `${nameSpacing(open).toFixed(4)}em`;
      row.tags.style.transform = `translate(${px(pull + 1)}, ${px(top + small + TAGS_GAP)})`;
      row.tags.style.opacity = clamp(1 - open * 3, 0, 1).toFixed(3);
      const said = smooth((open - 0.5) * 2);
      row.words.style.top = px(wordsTop(size, size.name * row.scales.open));
      row.words.style.visibility = said < 0.004 ? "hidden" : "";
      row.words.style.opacity = said.toFixed(3);
      row.words.style.transform = `translateY(${px(14 * (1 - smooth(open)))})`;
    }
  }

  function drawPhoto(width: number, water: Water) {
    const seen = clamp(pictured.get(), 0, 1);
    photo.style.visibility = seen < 0.004 ? "hidden" : "";
    photo.style.opacity = seen.toFixed(3);
    if (seen < 0.004) {
      if (layers.size > 0 && pictured.get() === 0 && !state!.rows.some(({ leaving }) => !leaving)) onFaded();
      return;
    }
    const outline = photoOutline(bed, water).map(([x, y]) => [x - bed.bank + PHOTO_SPILL.left, y - bed.top + PHOTO_SPILL.top] as const);
    const box = { width: width - bed.bank + PHOTO_SPILL.left, height: bed.height + PHOTO_SPILL.top };
    shape.style.clipPath = path(`${softPath(outline)}V${box.height + 40}H${box.width + 90}`);
    for (const [key, layer] of layers) {
      const share = clamp(layer.wipe.get(), 0, 1);
      const front = wipeOutline({ ...box, share, time: water.time });
      layer.layer.style.clipPath = front ? path(softPath(...front)) : "none";
      layer.picture.style.transform = `scale(${mix(1.07, 1, share).toFixed(4)})`;
      if (!front && !layer.told) {
        layer.told = true;
        onCovered(key);
      }
    }
  }

  function drawRibbons({ lines }: Ground, water: Water) {
    ribbons.forEach(({ line, flow: flowing, lane, rank, fade, from }, index) => {
      const { left, right, share } = lines[index];
      const flow = clamp(flowing.get(), 0, 1);
      const seen = share > 0.004 || flow > 0.004;
      line.style.display = seen ? "" : "none";
      if (!seen) return;
      let drawn = (right - left) * share;
      let way: string;
      // One that still belongs to a phone waits until it has been sent anew.
      if (flow > 0.004 && (from === "above" || from === "left" || from === "right")) {
        const course = { from, lane: lane.get(), rank: rank.get() };
        const next = lines[index + (from === "right" ? -1 : 1)];
        const runs = ribbon({ course, left, right, crowd: next?.open ?? 0, flow, bed, water });
        way = seenRuns(runs, share, flow).map((run) => softPath(run)).join("");
        drawn += flow * bed.height;
      } else {
        // Only a line, drawn towards where it would flow.
        const back = (left + right) / 2 > bed.bank;
        way = `M${(back ? right : left).toFixed(1)} ${LINE_Y}h${(back ? -drawn : drawn).toFixed(1)}`;
      }
      line.setAttribute("d", way);
      line.style.opacity = (clamp(fade.get(), 0, 1) * clamp(drawn / 26 - 0.15, 0, 1)).toFixed(3);
    });
  }

  /** The page scrolls on the same spring as the rows move, so that it goes only one way. */
  function bring({ foot }: Ground, atOnce: boolean) {
    if (!brought || brought.stop !== null) return;
    const { row, page } = brought;
    const high = page + foot + row.to - STOPS.high;
    const { state: header } = nextHeaderState({ state: "scrolled", lastY: window.scrollY }, high, window.innerHeight);
    brought.stop = row.to === 0 ? STOPS.first : header === "hidden" ? STOPS.high : STOPS.other;
    put(bringing, 0);
    go(bringing, 1, SPRINGS.bring, atOnce);
  }

  /** After the page or its words have changed their size. */
  function follow(atOnce: boolean) {
    const now = ground.get();
    if (!now || !state) return;
    measure(now);
    aim(now, atOnce);
    bring(now, atOnce);
    drawNow();
  }

  const stopListening = ground.listen((atOnce) => {
    if (atOnce) follow(true);
    else frame.postRender(draw);
  });

  return {
    show(next: PlacesState) {
      state = next;
      if (near !== null && !next.rows.some(({ id, leaving }) => id === near && !leaving)) near = null;
      collect();
      if (!stillQuery.matches) stir();
      follow(stillQuery.matches);
    },
    /** To call before a place is opened by hand. On a phone it comes to the top of the screen while the rows move around it. */
    bring(id: string) {
      const now = ground.get();
      const row = rows.get(id);
      if (!now || now.wide || !row) return;
      const page = below.offsetParent!.getBoundingClientRect().top + window.scrollY;
      brought = { row, page, from: page + now.foot + row.y.get() - window.scrollY, stop: null };
    },
    /** The mouse or the keyboard came to a row, or left it. */
    look(id: string | null) {
      if (near === id) return;
      near = id;
      const now = ground.get();
      if (!now) return;
      aim(now, stillQuery.matches);
      frame.postRender(draw);
    },
    destroy() {
      left.abort();
      observer.disconnect();
      stopListening();
      cancelFrame(draw);
      stopSprings();
    },
  };
}

export type PlacesDrawing = ReturnType<typeof createPlacesDrawing>;
