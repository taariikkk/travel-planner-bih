import type { MotionValue } from "motion/react";
import type { Course, PhoneCourse } from "../lib/ribbon-paths";
import { one } from "../components/tok/parts";

type Moving = (start: number) => MotionValue<number>;

/** A row of the list: its elements, and what springs move about it. */
export function rowParts(item: HTMLElement, moving: Moving) {
  return {
    item, strip: one<HTMLElement>(item, "strip"), picture: one<HTMLElement>(item, "picture"), shade: one<HTMLElement>(item, "shade"), credit: one<HTMLElement>(item, "credit"),
    name: one<HTMLElement>(item, "name"), tags: one<HTMLElement>(item, "tags"), words: one<HTMLElement>(item, "words"),
    y: moving(0), height: moving(0), slot: moving(0), open: moving(0), seen: moving(0), near: moving(0),
    /** On a phone: the night above the photo of an open place, where the ribbons lie. */
    lead: moving(0),
    fresh: true, leaving: false, told: false,
    /** Where y is on its way to. */
    to: 0,
    wordsHeight: 0, tagsHeight: 0, scales: { open: 1, closed: 1, width: 0 },
    /** Its credit stands beside the name, not beside the tags. */
    up: false,
    /** Width against height of its photo, once that has come. */
    aspect: 1.5,
  };
}

export type RowParts = ReturnType<typeof rowParts>;

/** A new large photo beside a computer. */
export function layerParts(layer: HTMLElement, moving: Moving) {
  return { layer, picture: one<HTMLElement>(layer, "layer-picture"), wipe: moving(0), fresh: true, told: false };
}

export type LayerParts = ReturnType<typeof layerParts>;

export function ribbonParts(line: SVGPathElement, moving: Moving) {
  return {
    line, flow: moving(0), lane: moving(0), rank: moving(0), fade: moving(1),
    /** When this changes, or on a phone the place it flows to, it is `turning`: it runs dry first, and then comes anew. */
    from: "above" as (Course | PhoneCourse)["from"], place: null as string | null, turning: false,
  };
}

export type RibbonParts = ReturnType<typeof ribbonParts>;
