"use client";

import { animate, useReducedMotion } from "motion/react";
import { type KeyboardEvent, type PointerEvent, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { waterShare } from "../../lib/bridge-gauge";
import type { BridgeDay } from "../../lib/dashboard";
import { type BridgeLayout, bridgeLayout, NARROW_SPAN, slosh, type Traveller, travellerX, wallPath, waterLevel, WIDE_FROM } from "../../lib/day-bridge";
import { formatDayDate, formatDayOfMonth, formatKm, formatLongDay, type Language, text } from "../../lib/i18n";
import { useLanguage } from "../language-provider";
import { BridgeBody, type Paints } from "./bridge-body";
import styles from "./day-bridge.module.css";

/** Room for the dates under the river. */
const LABELS = 58;
/** The page keeps its text this wide at most; the river goes on to the edges of the screen. */
const CONTENT = 1240;
/** How tall the reflection is, seen flat across the water. */
const MIRROR = 0.55;

const RISE_MS = 780;
const SINK_MS = 300;
const EASE_OUT = "cubic-bezier(.16, 1, .3, 1)";
const MAX_RINGS = 7;
/** Lines on the water, thinner and wider apart further down. */
const RIPPLES = [10, 19, 31, 46, 64, 84];
const PEBBLES = [13, 27, 43, 61];

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export type BridgeMoney = { plannedKm: number | null; totalKm: number };

type Props = {
  days: readonly BridgeDay[];
  /** The day whose arch is lit, by its number. */
  selected: number | null;
  /** Without it the bridge is only a picture: nothing to choose, nothing for a screen reader. */
  onSelect?: (dayNumber: number) => void;
  /** The water. Without money or without a plan the bed is dry. */
  money?: BridgeMoney;
  traveller?: Traveller | null;
  /**
   * The id of the element that shows the chosen day; the days are its tabs, named by `bridgeTabId`. Without it, on a page
   * that shows all days, they are buttons that lead to a day, and every press counts, also on the chosen one.
   */
  panelId?: string;
  label?: string;
  /** Another trip: its bridge rises out of the river, and the water goes on from where it stands. */
  tripKey: string;
  /** Whether the first bridge rises as well. */
  rises?: boolean;
  /** The bridge goes under, because another one is about to come. */
  sunk?: boolean;
};

export const bridgeTabId = (panelId: string, dayNumber: number) => `${panelId}-tab-${dayNumber}`;

/** The width of an element, 0 until it is on the page. */
function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // It reports the first size before anything is painted.
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

function describe(day: BridgeDay, isLast: boolean, language: Language): string {
  const labels = text[language].dashboard.bridge;
  return [
    labels.day(day.dayNumber), day.date && formatLongDay(day.date, language), labels.items(day.itemCount), !isLast && labels.night(day.stay),
  ].filter(Boolean).join(", ");
}

/**
 * A trip as a stone bridge: every day is an arch, every night a window in the pier after it, the water is what was spent
 * and the light is the traveller. The days are tabs or buttons; all else is a picture of what the page also says in words.
 */
export function DayBridge(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const width = useWidth(host);
  return <div ref={host} className={styles.bridge}>{width > 0 && <Bridge {...props} width={width} />}</div>;
}

function Bridge({ days, selected, onSelect, money, traveller = null, panelId, label, tripKey, rises = false, sunk = false, width }: Props & { width: number }) {
  const language = useLanguage();
  const labels = text[language].dashboard.bridge;
  const still = useReducedMotion() ?? false;
  const id = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const compact = width < WIDE_FROM;
  const outer = compact ? 0 : Math.max(clamp(width * 0.04, 24, 48), (width - CONTENT) / 2);
  const count = days.length;
  const layout = useMemo(() => bridgeLayout({ width: width - 2 * outer, days: count, compact }), [compact, count, outer, width]);

  const plannedKm = money?.plannedKm ?? null;
  const share = money && plannedKm !== null ? waterShare(plannedKm, money.totalKm) : null;
  const dry = share === null;
  const over = share !== null && share > 1;
  const [left, right] = [-outer, layout.total + outer];
  const full = right - left;
  const mark = waterLevel(layout, 1);
  const wide = full > width + 1;

  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  /** What moves with every frame is moved here, past React. */
  const part = (name: string) => canvas.current?.querySelector<SVGElement | HTMLElement>(`[data-part="${name}"]`);
  const tabs = useRef(new Map<number, HTMLElement>());

  /* ---------- The water: it rests on its level and moves only when the level changes ---------- */
  const river = useRef({ level: waterLevel(layout, share), swell: 0, flow: 0 });
  const shown = useRef<{ layout: BridgeLayout; share: number | null; tripKey: string } | null>(null);

  function paintWater() {
    const { level, swell, flow } = river.current;
    let line = `M${left} ${level}H${right}`;
    if (swell > 0.05) {
      const points: string[] = [];
      for (let x = left; x <= right; x += 18) points.push(`${x} ${(level + swell * Math.sin((x + flow * 3) / 62)).toFixed(2)}`);
      line = `M${points.join("L")}L${right} ${level}`;
    }
    part("surface")?.setAttribute("d", line);
    for (const name of ["water", "depth"]) part(name)?.setAttribute("d", `${line}V${layout.height}H${left}Z`);
    part("dryClip")?.setAttribute("height", String(Math.max(0, level + 80 + swell)));
    part("wetClip")?.setAttribute("y", String(level - swell));
    part("wetClip")?.setAttribute("height", String(Math.max(0, layout.height - level + swell)));
    part("mirror")?.setAttribute("transform", `translate(0 ${level * (1 + MIRROR)}) scale(1 ${-MIRROR})`);
    part("ripples")?.setAttribute("transform", `translate(${flow % 60} ${level})`);
    // Never on top of the words of the plan: under the surface below it, above the surface once the plan is passed.
    part("spent")?.style.setProperty("transform", `translateY(${level + (over ? -24 : 6)}px)`);
  }

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { layout, share, tripKey };
    const to = waterLevel(layout, share);
    const from = river.current.level;
    const sameTrip = before?.tripKey === tripKey;
    const moves = before !== null && before.layout.height === layout.height && (before.share !== share || !sameTrip) && Math.abs(to - from) >= 0.5;
    if (!moves || still) {
      river.current = { ...river.current, level: to, swell: 0 };
      paintWater();
      return;
    }
    // Money makes the water splash and settle; another trip only has another level.
    const wave = sameTrip ? Math.min(4, Math.abs(to - from) / 7) : 0;
    const work = animate(0, 1, {
      duration: sameTrip ? 1.3 : 1,
      ease: "linear",
      onUpdate(t) {
        river.current.level = from + (to - from) * (sameTrip ? slosh(t) : easeInOut(t));
        river.current.swell = wave * (1 - t) ** 1.5 * Math.min(1, t * 8);
        river.current.flow += (1 - t) * 1.6;
        paintWater();
      },
    });
    return () => work.stop();
    // The painting reads this render; only these decide when the water moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, share, still, tripKey]);

  // A render can bring new parts, such as the river of a trip that has just got its plan.
  useLayoutEffect(paintWater);

  /* ---------- The bridge comes and goes ---------- */
  const pieces = () => [...svg.current?.querySelectorAll<SVGGElement>("[data-piece]") ?? []];
  const under = layout.bed - layout.deck + 70;
  const risen = useRef(rises ? null : tripKey);

  useLayoutEffect(() => {
    const before = risen.current;
    if (before === tripKey) return;
    risen.current = tripKey;
    if (still) return;
    const step = Math.min(90, 520 / count);
    const moves = pieces().map((piece) => piece.animate(
      [{ transform: `translateY(${under}px)` }, { transform: "translateY(0)" }],
      { duration: RISE_MS, delay: Number(piece.dataset.piece) * step, easing: EASE_OUT, fill: "backwards" },
    ));
    const box = canvas.current;
    const settle = () => box?.removeAttribute("data-rising");
    box?.setAttribute("data-rising", "");
    const done = window.setTimeout(settle, RISE_MS + count * step);
    return () => {
      window.clearTimeout(done);
      settle();
      moves.forEach((move) => move.cancel());
      risen.current = before;
    };
    // Only another trip raises another bridge; the sizes are those of the moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey]);

  useEffect(() => {
    if (!sunk || still) return;
    const moves = pieces().map((piece) => piece.animate(
      [{ transform: "translateY(0)" }, { transform: `translateY(${under}px)` }],
      { duration: SINK_MS - 60, delay: (Number(piece.dataset.piece) / count) * 60, easing: "cubic-bezier(.6, 0, .9, .5)", fill: "both" },
    ));
    return () => moves.forEach((move) => move.cancel());
  }, [count, still, sunk, under]);

  /* ---------- The light of the traveller ---------- */
  const goal = travellerX(layout, traveller);
  const starts = traveller && "currentDay" in traveller ? layout.start - 20 : left - 40;
  const arrived = useRef(rises ? null : tripKey);

  function placeTraveller(x: number) {
    part("you")?.setAttribute("transform", `translate(${x} ${layout.roadAt(x) - layout.road / 2 - 11})`);
  }

  useLayoutEffect(() => {
    if (goal === null) return;
    const before = arrived.current;
    arrived.current = tripKey;
    if (before === tripKey || still) {
      placeTraveller(goal);
      return;
    }
    placeTraveller(starts);
    const walk = animate(starts, goal, { delay: 0.42, duration: 1.05, ease: "easeInOut", onUpdate: placeTraveller });
    return () => {
      walk.stop();
      arrived.current = before;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, layout, still, tripKey]);

  /* ---------- Choosing a day ---------- */
  const centred = useRef<string | null>(null);
  useEffect(() => {
    const column = selected === null ? undefined : layout.columns[selected - 1];
    if (!wide || !column) return;
    // The first time there is nothing to slide from.
    const smooth = centred.current === tripKey && !still;
    centred.current = tripKey;
    scroller.current?.scrollTo({ left: column.center + outer - width / 2, behavior: smooth ? "smooth" : "auto" });
  }, [layout, outer, selected, still, tripKey, wide, width]);

  function choose(dayNumber: number) {
    if (dayNumber !== selected) onSelect?.(dayNumber);
  }

  function onKeyDown(event: KeyboardEvent, dayNumber: number) {
    const to = { ArrowRight: Math.min(count, dayNumber + 1), ArrowLeft: Math.max(1, dayNumber - 1), Home: 1, End: count }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(to);
    tabs.current.get(to)?.focus({ preventScroll: true });
  }

  /** The mouse is pressed on the arches: going over them goes through the days. */
  const sliding = useRef(false);
  useEffect(() => {
    const release = () => { sliding.current = false; };
    window.addEventListener("pointerup", release);
    return () => window.removeEventListener("pointerup", release);
  }, []);

  function enter(event: PointerEvent, dayNumber: number) {
    if (event.pointerType !== "mouse") return;
    setHovered(dayNumber);
    if (sliding.current && panelId) choose(dayNumber);
  }

  /* ---------- A lantern on the stone and rings on the water, for the mouse alone ---------- */
  const frame = useRef(0);
  const lastRing = useRef(0);
  useEffect(() => () => window.cancelAnimationFrame(frame.current), []);

  function ripple(x: number) {
    const rings = part("rings");
    if (still || dry || !rings) return;
    if (rings.childElementCount >= MAX_RINGS) rings.firstElementChild?.remove();
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
    for (const [name, value] of Object.entries({ cx: x, cy: river.current.level + 5, rx: 46, ry: 6 })) ring.setAttribute(name, String(value));
    rings.append(ring);
    ring.animate([{ transform: "scale(.08)", opacity: 0.9 }, { transform: "scale(1)", opacity: 0 }], { duration: 1300, easing: "ease-out", fill: "forwards" })
      .finished.then(() => ring.remove(), () => ring.remove());
  }

  function followMouse(event: PointerEvent) {
    if (event.pointerType !== "mouse" || frame.current) return;
    const { clientX, clientY, timeStamp } = event;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0;
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const x = clientX - box.left - outer;
      const y = clientY - box.top;
      const { level } = river.current;
      part("lamp")?.setAttribute("cx", String(x));
      part("lamp")?.setAttribute("cy", String(y));
      part("lantern")?.toggleAttribute("data-on", y > 0 && y < level + 10);
      if (y > level && y < layout.height && timeStamp - lastRing.current > 150) {
        lastRing.current = timeStamp;
        ripple(x);
      }
    });
  }

  function leave() {
    part("lantern")?.removeAttribute("data-on");
    setHovered(null);
  }

  const paints: Paints = useMemo(() => ({ stone: `url(#${id}-stone)`, courses: `url(#${id}-courses)`, glow: `url(#${id}-glow)`, light: `url(#${id}-light)` }), [id]);
  const lit = useMemo(() => [
    ...days.flatMap((day, index) => (day.itemCount > 0 ? wallPath(layout, layout.columns[index]) : [])),
    ...layout.piers.map(({ center, width: thick }) => `M${center - thick / 2} ${layout.bed}V${layout.roadAt(center)}h${thick}V${layout.bed}Z`),
  ].join(""), [days, layout]);
  const body = { layout, outer, days, selected, hovered, still: still || sunk, paints };
  const narrow = layout.span < NARROW_SPAN;
  const size = clamp(layout.span * 0.22, 15, 52);
  const tip = narrow && hovered !== null ? days[hovered - 1] : undefined;
  const Tag = onSelect ? "button" : "span";

  /** What a day is to somebody who does not see the drawing. */
  function control(day: BridgeDay, isLast: boolean, isSelected: boolean) {
    if (!onSelect) return {};
    const shared = {
      type: "button" as const, "aria-label": describe(day, isLast, language), onFocus: () => setHovered(day.dayNumber), onBlur: () => setHovered(null),
    };
    if (!panelId) return { ...shared, "aria-current": isSelected || undefined, onClick: () => onSelect(day.dayNumber) };
    return {
      ...shared, role: "tab", id: bridgeTabId(panelId, day.dayNumber), "aria-selected": isSelected, "aria-controls": panelId, tabIndex: isSelected ? 0 : -1,
      onClick: () => choose(day.dayNumber), onKeyDown: (event: KeyboardEvent) => onKeyDown(event, day.dayNumber),
    };
  }
  const row = !onSelect ? { "aria-hidden": true } : panelId ? { role: "tablist", "aria-label": label } : { role: "group", "aria-label": label };

  return (
    <>
      <div ref={scroller} className={styles.scroll} data-wide={wide || undefined}>
        <div ref={canvas} className={styles.canvas} style={{ width: full, height: layout.height + LABELS }}
          onPointerMove={followMouse} onPointerLeave={leave}>
          <svg ref={svg} className={styles.drawing} width={full} height={layout.height} viewBox={`${left} 0 ${full} ${layout.height}`} aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id={`${id}-stone`} gradientUnits="userSpaceOnUse" x1="0" y1={layout.deck - 16} x2="0" y2={layout.bed}>
                <stop offset="0" stopColor="#4b5a51" /><stop offset=".55" stopColor="#34433b" /><stop offset="1" stopColor="#1f2e28" />
              </linearGradient>
              <pattern id={`${id}-courses`} width="46" height="24" patternUnits="userSpaceOnUse">
                <path d="M0 .5H46M0 12.5H46M9 .5V12.5M31 .5V12.5M20 12.5V24.5M44 12.5V24.5" stroke="#0b1815" strokeOpacity=".26" fill="none" />
              </pattern>
              <linearGradient id={`${id}-river`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#2f8f7f" stopOpacity=".72" /><stop offset="1" stopColor="#15423b" stopOpacity=".6" />
              </linearGradient>
              <linearGradient id={`${id}-depth`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#10211d" stopOpacity="0" /><stop offset=".5" stopColor="#10211d" stopOpacity=".3" /><stop offset="1" stopColor="#10211d" />
              </linearGradient>
              <linearGradient id={`${id}-light`} gradientUnits="userSpaceOnUse" x1="0" y1={layout.crown} x2="0" y2={layout.bed}>
                <stop offset="0" stopColor="#ece6da" stopOpacity=".05" /><stop offset="1" stopColor="#ece6da" stopOpacity=".26" />
              </linearGradient>
              <radialGradient id={`${id}-glow`}><stop offset="0" stopColor="#f6ecd2" stopOpacity=".55" /><stop offset="1" stopColor="#f6ecd2" stopOpacity="0" /></radialGradient>
              <radialGradient id={`${id}-you`}><stop offset="0" stopColor="#5dc1ac" stopOpacity=".75" /><stop offset="1" stopColor="#5dc1ac" stopOpacity="0" /></radialGradient>
              <radialGradient data-part="lamp" id={`${id}-lamp`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="190">
                <stop offset="0" stopColor="#f1e6c8" stopOpacity=".34" /><stop offset=".45" stopColor="#ece6da" stopOpacity=".12" /><stop offset="1" stopColor="#ece6da" stopOpacity="0" />
              </radialGradient>
              <clipPath id={`${id}-dry`}><rect data-part="dryClip" x={left - 4} y={-80} width={full + 8} height={0} /></clipPath>
              <clipPath id={`${id}-wet`}><rect data-part="wetClip" x={left} y={0} width={full} height={0} /></clipPath>
            </defs>
            <g clipPath={`url(#${id}-dry)`}>
              {!dry && <path className={styles.mark} d={`M${left} ${mark}H${right}`} />}
              <BridgeBody key={tripKey} {...body} id={`${id}-above`} />
              <path data-part="lantern" className={styles.lantern} d={lit} fill={`url(#${id}-lamp)`} />
            </g>
            {!dry && (
              <>
                <g clipPath={`url(#${id}-wet)`}>
                  <path data-part="water" fill={`url(#${id}-river)`} />
                  <g data-part="mirror" className={styles.mirror}><BridgeBody key={tripKey} {...body} id={`${id}-below`} /></g>
                  <path data-part="depth" fill={`url(#${id}-depth)`} />
                  <g data-part="ripples" className={styles.ripples}>
                    {RIPPLES.map((y, index) => (
                      <path key={y} d={`M${left - 60} ${y}H${right + 60}`} strokeOpacity={Math.max(0.05, 0.2 - index * 0.032)} strokeDashoffset={index * 57}
                        strokeDasharray={`${40 + index * 26} ${70 + index * 34} ${16 + index * 8} ${120 - index * 9}`} />
                    ))}
                  </g>
                  <g data-part="rings" className={styles.rings} />
                </g>
                <path data-part="surface" className={styles.surface} />
              </>
            )}
            {dry && (
              <g className={styles.pebbles}>
                <path d={`M${left} ${layout.bed}H${right}`} strokeWidth={1.5} strokeOpacity={0.55} strokeDasharray="1 9" />
                {PEBBLES.map((y, index) => (
                  <path key={y} d={`M${left} ${layout.bed + y}H${right}`} strokeOpacity={0.34 - index * 0.08} strokeWidth={2 + index * 0.5} strokeDashoffset={index * 13}
                    strokeDasharray={`${1 + index * 3} ${17 + index * 9} ${2 + index} ${31 - index * 4}`} />
                ))}
              </g>
            )}
            {goal !== null && (
              <g data-part="you"><circle r="26" fill={`url(#${id}-you)`} /><circle r="5.5" className={styles.you} /><circle r="2.2" className={styles.youCore} /></g>
            )}
          </svg>

          {!dry && !compact && plannedKm !== null && money && (
            <>
              <p className={styles.amount} aria-hidden="true" style={{ transform: `translateY(${mark + (over ? 5 : -23)}px)` }}>{labels.plan(formatKm(plannedKm, language))}</p>
              <p data-part="spent" className={styles.amount} data-spent="" aria-hidden="true">{formatKm(money.totalKm, language)}</p>
            </>
          )}

          <div className={styles.days} {...row}
            onPointerDown={onSelect && ((event) => { sliding.current = event.pointerType === "mouse" && event.button === 0; })}>
            {days.map((day, index) => {
              const column = layout.columns[index];
              const what = onSelect || day.itemCount > 0 ? labels.items(day.itemCount) : "";
              const isSelected = day.dayNumber === selected;
              const short = narrow && day.date ? formatDayOfMonth(day.date, language) : null;
              return (
                <Tag
                  key={day.dayNumber}
                  ref={(element: HTMLElement | null) => {
                    if (element) tabs.current.set(day.dayNumber, element);
                    else tabs.current.delete(day.dayNumber);
                  }}
                  className={styles.day}
                  data-planned={day.itemCount > 0 || undefined}
                  data-past={day.past || undefined}
                  data-selected={isSelected || undefined}
                  style={{ left: column.x + outer, width: column.width }}
                  onPointerEnter={(event: PointerEvent) => enter(event, day.dayNumber)}
                  {...control(day, index === count - 1, isSelected)}
                >
                  <span className={styles.number} style={{ top: layout.crown + 8, fontSize: size }}>{day.dayNumber}</span>
                  <span className={styles.date} style={{ top: layout.height + 6 }}>
                    <span className={styles.when}>{short ? short.day : narrow ? "" : day.date ? formatDayDate(day.date, language) : what}</span>
                    <span className={styles.what}>{short ? (index === 0 || day.date?.endsWith("-01")) && short.month : day.date && what}</span>
                  </span>
                </Tag>
              );
            })}
          </div>
        </div>
      </div>
      {tip && (
        <p className={styles.tip} aria-hidden="true" style={{ left: clamp(layout.columns[tip.dayNumber - 1].center + outer, 90, width - 90), top: layout.roadAt(layout.columns[tip.dayNumber - 1].center) }}>
          {[tip.date && formatDayDate(tip.date, language), labels.items(tip.itemCount)].filter(Boolean).join(", ")}
        </p>
      )}
    </>
  );
}
