"use client";

import { animate } from "motion/react";
import { memo, useEffect, useRef, useState } from "react";
import type { BridgeDay } from "../../lib/dashboard";
import { archLine, type BridgeLayout, type Column, deckLine, keystone, type Pier, ringLine, ringStones, wallPath } from "../../lib/day-bridge";
import styles from "./day-bridge.module.css";

/** Paints that both copies of the bridge share; they are defined once, beside them. */
export type Paints = { stone: string; courses: string; glow: string; light: string };

/** How long an arch takes from its first stone to its keystone. */
export const STONES_MS = 720;
/** How long after the arches the windows light up, one after another. */
const windowDelay = (index: number, count: number) => Math.round(index * Math.min(60, 420 / count));

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const easeOut = (t: number) => 1 - (1 - t) ** 4;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

type ArchProps = { layout: BridgeLayout; column: Column; day: BridgeDay; selected: boolean; hovered: boolean; still: boolean; paints: Paints; maskId: string };

/**
 * The arch of one day: stone once something is planned, before that a dashed line. When a day gets its first item while
 * it is on screen, the stones climb from both feet, the wall follows them and the keystone comes last.
 */
function Arch({ layout, column, day, selected, hovered, still, paints, maskId }: ArchProps) {
  const planned = day.itemCount > 0;
  const [seen, setSeen] = useState(planned);
  const [building, setBuilding] = useState(false);
  const stones = useRef<SVGPathElement>(null);
  const wall = useRef<SVGRectElement>(null);

  if (planned !== seen) {
    setSeen(planned);
    setBuilding(planned && !still);
  }

  const bed = layout.bed;
  const tall = bed - layout.deck + 30;
  useEffect(() => {
    if (!building) return;
    const work = animate(0, 1, {
      duration: STONES_MS / 1000,
      ease: "linear",
      onUpdate(t) {
        const reach = easeOut(clamp(t / 0.8, 0, 1)) * 0.5;
        const height = easeInOut(clamp((t - 0.22) / 0.78, 0, 1)) * tall;
        stones.current?.setAttribute("stroke-dasharray", `${reach} ${1 - 2 * reach} ${reach} 1`);
        wall.current?.setAttribute("y", String(bed - height));
        wall.current?.setAttribute("height", String(height + 20));
      },
      onComplete: () => setBuilding(false),
    });
    return () => work.stop();
  }, [bed, building, tall]);

  const half = layout.road / 2;
  const ring = ringLine(layout, column);
  const cut = ringStones(layout, column);
  const key = keystone(layout, column);
  const face = wallPath(layout, column);
  const edge = deckLine(layout, column, -half);
  const around = { x: column.x - 24, width: column.width + 48 };

  return (
    <g className={styles.arch} data-piece={column.dayNumber - 0.5} data-planned={planned || undefined} data-past={day.past || undefined}
      data-selected={selected || undefined} data-hovered={hovered || undefined} data-building={building || undefined}>
      {building && (
        <defs>
          <mask id={`${maskId}-ring`} maskUnits="userSpaceOnUse" {...around} y={-20} height={bed + 40}>
            <path ref={stones} d={ring} fill="none" stroke="#fff" strokeWidth={layout.ring + 10} pathLength={1} strokeDasharray="0 1" />
          </mask>
          <clipPath id={`${maskId}-wall`}><rect ref={wall} {...around} y={bed} height={0} /></clipPath>
        </defs>
      )}
      <g className={styles.ghost}><path d={archLine(layout, column, layout.ring / 2)} /><path d={edge} /></g>
      <g className={styles.stone}>
        <g clipPath={building ? `url(#${maskId}-wall)` : undefined}>
          <path d={face} fill={paints.stone} fillRule="evenodd" />
          <path d={face} fill={paints.courses} fillRule="evenodd" />
          <path d={deckLine(layout, column)} className={styles.road} strokeWidth={layout.road} />
          <path d={edge} className={styles.edge} />
          <path d={deckLine(layout, column, half + 0.5)} className={styles.shade} />
        </g>
        <g mask={building ? `url(#${maskId}-ring)` : undefined}>
          <path d={ring} className={styles.seat} strokeWidth={layout.ring + 2} />
          <path d={ring} className={styles.stones} strokeWidth={layout.ring} strokeDasharray={cut.dash} strokeDashoffset={cut.offset} />
        </g>
        <path d={key.path} className={styles.key} data-keystone={column.dayNumber} />
      </g>
    </g>
  );
}

/** The pier after a day, with the window of its night. The window lights up once the night has a stay. */
function PierOfNight({ layout, pier, index, lit, still, paints }: { layout: BridgeLayout; pier: Pier; index: number; lit: boolean; still: boolean; paints: Paints }) {
  const [seen, setSeen] = useState(lit);
  /** Just lit: it flares up, so the eye finds what has changed. */
  const [fresh, setFresh] = useState(false);
  if (lit !== seen) {
    setSeen(lit);
    setFresh(lit && !still);
  }

  const { center, width } = pier;
  const { bed, crown } = layout;
  const left = center - width / 2;
  const right = center + width / 2;
  const top = layout.roadAt(center);
  const half = layout.road / 2;
  const body = `M${left} ${bed}V${top}H${right}V${bed}Z`;
  // The prow that splits the river, wider than the pier and lower than the arches spring.
  const wide = width * 1.42;
  const prow = bed - (bed - crown) * 0.64;
  const roof = prow + Math.min(16, width * 0.6);
  const pane = clamp(width * 0.34, 3.5, 9);
  const paneTop = crown - (layout.compact ? 6 : 8);
  const paneFoot = paneTop + pane * 1.9;

  return (
    <g data-piece={index} style={{ "--late": `${windowDelay(index, layout.columns.length)}ms` } as React.CSSProperties}>
      <path d={body} fill={paints.stone} />
      <path d={body} fill={paints.courses} />
      <path d={`M${left + 0.5} ${top + 5}V${bed}`} className={styles.litSide} />
      <path d={`M${right - 0.5} ${top + 5}V${bed}`} className={styles.darkSide} />
      <rect x={left - 2} y={top - half} width={width + 4} height={layout.road} className={styles.cap} />
      <path d={`M${left - 2} ${top - half}h${width + 4}`} className={styles.edge} />
      <path d={`M${center - wide / 2} ${bed}V${roof}L${center} ${prow}V${bed}Z`} className={styles.prowLit} />
      <path d={`M${center} ${prow}L${center + wide / 2} ${roof}V${bed}H${center}Z`} className={styles.prowDark} />
      {pier.night !== null && (
        <g className={styles.night} data-night={pier.night} data-lit={lit || undefined} data-fresh={fresh || undefined}>
          <ellipse className={styles.glow} cx={center} cy={(paneTop + paneFoot) / 2} rx={pane * 3.6} ry={pane * 3.4} fill={paints.glow} />
          <path className={styles.glass} d={`M${center - pane / 2} ${paneFoot}V${paneTop + pane / 2}A${pane / 2} ${pane / 2} 0 0 1 ${center + pane / 2} ${paneTop + pane / 2}V${paneFoot}Z`} />
        </g>
      )}
    </g>
  );
}

/** The bank runs to the edge of the screen and meets the road at the first or the last pier. */
function Bank({ layout, outer, side }: { layout: BridgeLayout; outer: number; side: -1 | 1 }) {
  const edge = side < 0 ? -outer - 2 : layout.total + outer + 2;
  const at = side < 0 ? layout.start - layout.pier / 2 : layout.start + layout.length + layout.pier / 2;
  const top = layout.deck - layout.road / 2;
  const line = `M${edge} ${top - 20}C${edge + (at - edge) * 0.35} ${top - 20} ${at + side * 46} ${top - 2} ${at} ${top}`;
  return <><path d={`${line}V${layout.bed + 2}H${edge}Z`} className={styles.bank} /><path d={line} className={styles.shore} /></>;
}

type BodyProps = {
  layout: BridgeLayout;
  outer: number;
  days: readonly BridgeDay[];
  selected: number | null;
  hovered: number | null;
  /** Changes at once, without stones that climb or windows that flare up. */
  still: boolean;
  paints: Paints;
  id: string;
};

/**
 * Everything that is made of stone. It is drawn twice, above the water and as its reflection: `<use>` would not carry
 * the states that the stylesheet sets.
 */
export const BridgeBody = memo(function BridgeBody({ layout, outer, days, selected, hovered, still, paints, id }: BodyProps) {
  const first = layout.columns[0];
  return (
    <g>
      <Bank layout={layout} outer={outer} side={-1} />
      <Bank layout={layout} outer={outer} side={1} />
      {/* The light of the chosen day goes under the arches and piers; over them it looks like a stain. */}
      {selected !== null && (
        <g className={styles.light} style={{ transform: `translateX(${(selected - 1) * layout.span}px)` }}><path d={`${archLine(layout, first)}Z`} fill={paints.light} /></g>
      )}
      {days.map((day, index) => (
        <Arch key={day.dayNumber} layout={layout} column={layout.columns[index]} day={day} selected={day.dayNumber === selected}
          hovered={day.dayNumber === hovered} still={still} paints={paints} maskId={`${id}-${day.dayNumber}`} />
      ))}
      {layout.piers.map((pier, index) => (
        <PierOfNight key={index} layout={layout} pier={pier} index={index} lit={pier.night !== null && Boolean(days[pier.night - 1].stay)} still={still} paints={paints} />
      ))}
    </g>
  );
});
