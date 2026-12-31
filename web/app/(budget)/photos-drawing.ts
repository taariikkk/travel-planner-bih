import { cancelFrame, frame, type MotionValue } from "motion/react";
import { all, createWriter, one, px } from "../components/tok/parts";
import { createSprings, PIXEL, SHARE, type Spring } from "../components/tok/springs";
import { NARROW_ROW, ROWS, rowHeights, rowTops, rowWords } from "../lib/budget-rows";
import { between, coverRow, coverTrip, type Lies, outlinePath, photoOutline, rowOutline, rowsEdge, WIDE_QUERY } from "../lib/budget-scene";

/** From one budget page to the other. The number and the bands go with the photo, so they have the same spring. */
export const PAGE_SPRING = [58, 0.998, SHARE] as const satisfies Spring;
const ROW_SPRING = [90, 0.949, PIXEL] as const satisfies Spring;

/** `open` is the trip whose page this is, or null among all budgets. `chosen` is the one that is shown beside them. */
export type ShownPhotos = { open: string | null; chosen: string | null };

/** The other rows are gone before the photo has opened, this far to the left. */
const AWAY = { sooner: 1.7, left: 90 } as const;
/** So much of the next row lies over the ground of this one. */
const UNDER_NEXT = 10;
/** Most photos are, and until one is there nobody knows. */
const USUAL_ASPECT = 1.5;
const FADE_IN = { duration: 450, easing: "ease-out" } as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) => from * (1 - share) + to * share;

type Row = {
  id: string;
  row: HTMLElement;
  parts: Record<"ground" | "picture" | "frame" | "veil" | "shade" | "link" | "name" | "title" | "state" | "sum", HTMLElement>;
  credit: HTMLElement | null;
  aspect: number;
  height: MotionValue<number>;
  open: MotionValue<number>;
  gone: MotionValue<number>;
  /** How wide the name and the amount are when nothing holds them back. */
  words: { name: number; sum: number };
  drawn: string;
};

/**
 * Draws the photos of all trips past React: rows with uneven edges that grow under the mouse, one of which opens into the
 * photo of its trip while the others leave. It finds what React has rendered by `data-part`, and draws at most once a
 * frame and only while something moves.
 */
export function createPhotosDrawing(root: HTMLElement, { still }: { still: boolean }) {
  const { value: moving, go, forget, destroy: stopSprings } = createSprings(ask);
  const wideQuery = window.matchMedia(WIDE_QUERY);
  const left = new AbortController();
  const write = createWriter();
  const list = one<HTMLElement>(root, "rows");

  let rows: Row[] = [];
  /** Photos that have been seen. */
  const known = new WeakSet<HTMLImageElement>();
  let shown: ShownPhotos | null = null;
  /** `trip` is the height of the photo of a trip, which is that of its page, and `text` that of the words at its foot. */
  let page = { wide: true, narrow: false, width: 0, screen: 0, trip: 0, text: 0, room: 0 };
  /** The page turned, and with it the place of the list and how far it is scrolled. So much lower the rows and the trip are still drawn. */
  let shift = { rows: 0, trip: 0 };
  let before: number | null = null;

  function ask() {
    frame.render(draw);
  }

  /* ---------- What the page decides ---------- */

  function find(row: HTMLElement): Row {
    const part = (name: string) => one<HTMLElement>(row, name);
    const same = rows.find((one) => one.row === row);
    if (same) return same;
    const made: Row = {
      id: row.dataset.trip ?? "", row, credit: all<HTMLElement>(row, "credit")[0] ?? null, aspect: USUAL_ASPECT, words: { name: 0, sum: 0 }, drawn: "",
      parts: { ground: part("ground"), picture: part("picture"), frame: part("frame"), veil: part("veil"), shade: part("shade"), link: part("link"), name: part("row-name"), title: part("row-title"), state: part("row-state"), sum: part("row-sum") },
      height: moving(0), open: moving(0), gone: moving(0),
    };
    const photo = made.parts.frame.querySelector("img");
    if (photo?.naturalWidth) know(made, photo);
    for (const words of [made.parts.title, made.parts.sum]) observer.observe(words);
    return made;
  }

  function know(own: Row, photo: HTMLImageElement) {
    own.aspect = photo.naturalWidth / photo.naturalHeight;
    known.add(photo);
  }

  /** The rows that React has now. New ones stand where they belong at once. */
  function collect(): Set<Row> {
    const last = new Set(rows);
    const next = all<HTMLElement>(list, "row").map(find);
    for (const row of last) if (!next.includes(row)) {
      forget(row.height, row.open, row.gone);
      for (const words of [row.parts.title, row.parts.sum]) observer.unobserve(words);
    }
    rows = next;
    return new Set(next.filter((row) => !last.has(row)));
  }

  function measure() {
    const wide = wideQuery.matches;
    const width = root.clientWidth;
    const who = all<HTMLElement>(root, "who")[0];
    page = {
      ...page, wide, width, narrow: !wide || rowsEdge(width) < NARROW_ROW, screen: window.innerHeight,
      room: rows.length > 0 ? one<HTMLElement>(list, "words").clientWidth || page.room : 0,
      // The photo that goes back to its row keeps the size that it had.
      ...(shown?.open ? { trip: wide ? root.clientHeight : who?.offsetHeight ?? 0, text: who?.offsetHeight ?? 0 } : {}),
    };
    for (const { words, parts } of rows) {
      // Nothing is as wide as nothing: a row that is not there cannot be measured.
      words.name = parts.title.offsetWidth || words.name;
      words.sum = parts.sum.offsetWidth || words.sum;
    }
  }

  function arrange(isNew: (row: Row) => boolean) {
    if (!shown) return;
    const chosen = rows.findIndex(({ id }) => id === shown?.chosen);
    rowHeights(rows.length, chosen, page.wide).forEach((height, index) => go(rows[index].height, height, ROW_SPRING, still || isNew(rows[index])));
  }

  /* ---------- Every frame ---------- */

  /** Where the photo lies on its row and on the page of its trip, or the outline of the country where there is none. */
  function placesOf({ parts: { picture }, aspect }: Row, index: number, height: number): [Lies, Lies] {
    const { width, wide, trip, screen } = page;
    if (picture.dataset.empty === undefined) {
      const focus = Number(picture.dataset.focus);
      return [coverRow({ width, height, index, wide }, aspect, focus), coverTrip({ width, height: trip, wide, screen }, aspect, focus)];
    }
    const edge = wide ? rowsEdge(width) : width;
    const small = Math.min(0.86 * height, 230);
    const large = wide ? Math.min(0.24 * width, 0.44 * trip) : Math.max(0, trip - 72);
    return [
      [0.58 * edge - small / 2, (height - small) / 2, small, small],
      wide ? [0.1775 * width - large / 2, 0.4 * trip - large / 2, large, large] : [width - large - 24, 60, large, large],
    ];
  }

  function draw() {
    const tops = rowTops(rows.map(({ height }) => height.get()), page.wide);
    rows.forEach((own, index) => {
      const { row, parts, credit, words } = own;
      const away = clamp(AWAY.sooner * own.gone.get());
      write(row, "display", away < 1 ? "block" : "none");
      if (away === 1) return;
      const open = clamp(own.open.get());
      const height = own.height.get();
      const top = tops[index];
      const drawn = [parts.picture.dataset.empty === undefined ? 0 : 1, top, height, open, away, shift.rows, shift.trip, page.width, page.trip, page.text, page.screen, page.room, own.aspect, words.name, words.sum, index].map((one) => Math.round(one * 1000)).join();
      if (drawn === own.drawn) return;
      own.drawn = drawn;

      write(row, "opacity", away > 0 ? (1 - away).toFixed(3) : "1");
      write(row, "transform", away > 0 ? `translateX(${px(-AWAY.left * away)})` : "none");
      write(row, "z-index", open > 0 ? "2" : "1");
      drawPicture(own, index, { top, height, open });

      const at = top + shift.rows;
      write(parts.link, "transform", `translateY(${px(at)})`);
      write(parts.link, "height", px(height));
      const place = rowWords({ height, first: index === 0, narrow: page.narrow, room: page.room, nameWidth: words.name, sumWidth: words.sum });
      write(parts.name, "transform", `translateY(${px(place.name)}) scale(${place.scale.toFixed(4)})`);
      write(parts.name, "max-width", px(Math.max(0, place.width)));
      write(parts.state, "transform", `translateY(${px(place.state)})`);
      write(parts.state, "max-width", px(page.narrow || index === 0 ? Math.max(0, page.room - words.sum - 14) : page.room));
      write(parts.sum, "transform", `translateY(${px(place.sum)})`);
      // Below the header on the first photo of a computer.
      if (credit) write(credit, "transform", `translateY(${px(at + (index === 0 && page.wide ? 92 : 8))})`);
    });
  }

  function drawPicture(own: Row, index: number, { top, height, open }: { top: number; height: number; open: number }) {
    const { ground, picture, frame: photo, veil, shade } = own.parts;
    const { width, wide, trip } = page;
    const row = open < 1 ? rowOutline({ width, top, height, index, wide }) : null;
    const whole = open > 0 ? photoOutline({ width, height: trip, wide }) : null;
    write(picture, "transform", `translateY(${px(mix(top + shift.rows, shift.trip, open))})`);
    // Both are measured from their own upper edge, and the picture from where that is on the way.
    const outline = row && whole ? outlinePath(between(row.map(([x, y]) => [x, y - top]), whole, open)) : row ? outlinePath(row, top) : outlinePath(whole!);
    write(picture, "clip-path", `path("${outline}")`);
    // The bands begin under the photos, and must not be seen between them.
    const covers = wide && open === 0 && index < rows.length - 1;
    write(ground, "display", covers ? "block" : "none");
    if (covers) {
      write(ground, "transform", `translateY(${px(top + shift.rows)})`);
      write(ground, "clip-path", `path("${outlinePath(rowOutline({ width, top, height: height + ROWS.wide.gap + UNDER_NEXT, index, wide }), top)}")`);
    }

    const [onRow, onTrip] = placesOf(own, index, height);
    const size = shown?.open === own.id ? onTrip : onRow;
    const [x, y, w] = onRow.map((from, at) => mix(from, onTrip[at], open));
    write(photo, "width", px(size[2]));
    write(photo, "height", px(size[3]));
    write(photo, "transform", `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(w / Math.max(1, size[2])).toFixed(5)})`);
    write(veil, "opacity", (1 - open).toFixed(3));
    write(shade, "opacity", open.toFixed(3));
    write(shade, "height", px(trip + 48));
    write(shade, "--text", px(page.text));
  }

  /* ---------- What changes the size of things ---------- */

  let seen = "";
  function resize() {
    const size = `${root.clientWidth} ${window.innerHeight}`;
    const other = size !== seen;
    seen = size;
    measure();
    arrange(() => other);
    draw();
  }
  // A band that opens beside a photo makes the page higher. This hears of it before the browser paints.
  const observer = new ResizeObserver(resize);
  // Loading does not bubble, but it can be caught on its way down.
  root.addEventListener("load", ({ target }) => {
    if (!(target instanceof HTMLImageElement)) return;
    const own = rows.find(({ row }) => row.contains(target));
    if (!own || !target.naturalWidth) return;
    // Another size of the same photo, for another size of the window.
    const first = !known.has(target);
    know(own, target);
    if (first && !still) target.animate([{ opacity: 0 }, { opacity: 1 }], FADE_IN);
    ask();
  }, { capture: true, signal: left.signal });
  observer.observe(root);
  // A photo that does not load leaves the outline of the country in its place.
  const swaps = new MutationObserver(ask);
  swaps.observe(list, { subtree: true, attributeFilter: ["data-empty"] });

  return {
    /** To call before the page turns into the other one. */
    leave() {
      before = list.getBoundingClientRect().top;
    },
    /** To call after React has rendered the same trips. */
    show(next: ShownPhotos) {
      const fresh = collect();
      const first = shown === null;
      shown = next;
      if (before !== null) {
        const moved = before - list.getBoundingClientRect().top;
        shift = next.open ? { rows: moved, trip: 0 } : { rows: 0, trip: moved };
        before = null;
      }
      for (const row of rows) {
        const atOnce = still || first || fresh.has(row);
        const mine = row.id === next.open;
        go(row.open, mine ? 1 : 0, PAGE_SPRING, atOnce);
        go(row.gone, next.open !== null && !mine ? 1 : 0, PAGE_SPRING, atOnce);
        // To be measured it has to be there.
        if (next.open === null) write(row.row, "display", "block");
      }
      const who = all<HTMLElement>(root, "who")[0];
      if (who) observer.observe(who);
      measure();
      arrange((row) => first || fresh.has(row));
      cancelFrame(draw);
      draw();
    },
    destroy() {
      left.abort();
      observer.disconnect();
      swaps.disconnect();
      cancelFrame(draw);
      stopSprings();
    },
  };
}

export type PhotosDrawing = ReturnType<typeof createPhotosDrawing>;
