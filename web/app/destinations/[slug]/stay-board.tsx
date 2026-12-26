"use client";

import { useInView } from "motion/react";
import { type CSSProperties, type MouseEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useShowEur } from "../../components/budget/use-show-eur";
import tok from "../../components/tok/tok.module.css";
import { countTypes, moveLimit, priceScale, scalePosition, scaleTicks, type PriceScale } from "../../lib/accommodations";
import type { Accommodation } from "../../lib/api";
import { toEur } from "../../lib/budget";
import { formatAmount, formatEurRange, formatKm, formatKmRange, text, type Language } from "../../lib/i18n";
import { formatDistance } from "./place-format";
import { useStays } from "./stays-context";
import styles from "./stays.module.css";

/** With fewer objects than this there is nothing to narrow down. */
const LIMIT_FROM = 4;
/** Rows that hold the place of the list while it loads. */
const WAITING_ROWS = 8;
/** The rows of the first drawing start one after another, up to this many. */
const DRAWN_IN_TURN = 10;

type Props = {
  language: Language;
  /** The list is asked for once this is true. */
  needed: boolean;
  /** How many objects the destination has, to hold their place while they load. */
  expected: number;
  onPick(id: string): void;
  /** Details open inside the list, under the row of `openId`. Without this a row leads somewhere else. */
  details?(stay: Accommodation): ReactNode;
  openId?: string | null;
  /** Show this many rows at first, the rest on request. */
  firstRows?: number;
  /** Stands beside the button for the rest of the rows. */
  action?: ReactNode;
  hoveredId?: string | null;
  onHover?(id: string | null): void;
  /** Row to focus when the list comes back from the details. */
  focusId?: string | null;
};

/**
 * Every price on one scale: a row for each object, its cheapest to its dearest night as a bar. The limit is a handle on
 * the scale itself, and its line runs down through the rows. The page and the map panel show the same board.
 */
export function StayBoard({ needed, expected, ...board }: Props) {
  const labels = text[board.language].destinationPage.stays;
  const { status, all, load, retry } = useStays();

  useEffect(() => { if (needed) load(); }, [load, needed]);

  if (status === "error") {
    return <div className={styles.message}>
      <p role="status">{labels.error}</p>
      <button type="button" className={`${tok.ghost} ${tok.small}`} onClick={retry}><span className={tok.buttonLabel}>{labels.retry}</span></button>
    </div>;
  }
  if (status === "loading") {
    return <div className={styles.board}>
      <div className={styles.waiting} aria-hidden="true">
        {Array.from({ length: Math.min(expected, WAITING_ROWS) }, (_, index) => <span key={index} />)}
      </div>
      <p className={tok.visuallyHidden} role="status">{labels.loading}</p>
    </div>;
  }
  return all.length > 0 ? <LoadedBoard {...board} /> : null;
}

function LoadedBoard({ language, onPick, details, openId = null, firstRows = Infinity, action, hoveredId = null, onHover, focusId = null }: Omit<Props, "needed" | "expected">) {
  const labels = text[language].destinationPage.stays;
  const { all, shown, filter, setFilter, sort, setSort } = useStays();
  const [showEur, setShowEur] = useShowEur();
  const [expanded, setExpanded] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  /** The bars draw once, when the board is well on the screen. */
  const drawn = useInView(boardRef, { once: true, margin: "0px 0px -25% 0px" });
  const ids = useId();
  const rowId = (id: string) => `${ids}-row-${id}`;

  useEffect(() => {
    if (focusId) document.getElementById(`${ids}-row-${focusId}`)?.focus();
  }, [focusId, ids]);

  const scale = priceScale(all);
  const limit = filter.limitKm === null ? 1 : scalePosition(scale, filter.limitKm);
  const ticks = scaleTicks(scale).map((km) => ({ km, at: scalePosition(scale, km) }));
  const types = countTypes(all);
  const visible = expanded ? shown : shown.slice(0, firstRows);
  const limitLabel = filter.limitKm === null ? labels.anyPrice : labels.upTo(formatKm(filter.limitKm, language));

  function toggleRest(event: MouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    const next = !expanded;
    setExpanded(next);
    // The rows come and go above the button: the focus moves to the first new one, and without them the page follows the button.
    requestAnimationFrame(() => {
      if (next) document.getElementById(rowId(shown[firstRows].id))?.focus({ preventScroll: true });
      else button.scrollIntoView({ block: "nearest" });
    });
  }

  return <div ref={boardRef} className={styles.board} data-limited={filter.limitKm !== null || undefined} style={{
    "--limit": limit,
    "--ticks": ticks.map(({ at }) => `linear-gradient(var(--hairline), var(--hairline)) ${at * 100}% 0 / 1px 100% no-repeat`).join(", "),
  } as CSSProperties}>
    <div className={styles.tools}>
      {types.length > 1 ? <div className={styles.group} role="group" aria-label={labels.groupsLabel}>
        {[{ type: "all" as const, count: all.length }, ...types].map(({ type, count }) => (
          <button key={type} type="button" className={styles.chip} aria-pressed={filter.type === type} onClick={() => setFilter((current) => ({ ...current, type }))}>
            {labels.groups[type]}<span className={styles.chipCount}>{count}</span>
          </button>
        ))}
      </div> : null}
      <div className={styles.options}>
        {all.length > 1 ? <div className={styles.sort} role="group" aria-label={labels.sort}>
          {(["distance", "price"] as const).map((item) => (
            <button key={item} type="button" className={styles.sortOption} aria-pressed={sort === item} onClick={() => setSort(item)}>
              {item === "distance" ? labels.nearest : labels.cheapest}
            </button>
          ))}
        </div> : null}
        <button type="button" className={styles.toggle} aria-pressed={showEur} onClick={() => setShowEur(!showEur)}>
          <span className={styles.mark} aria-hidden="true" />{text[language].budget.details.withEur}
        </button>
      </div>
    </div>

    <div className={styles.axis}>
      <p className={styles.limit}>{all.length >= LIMIT_FROM ? limitLabel : labels.price}</p>
      <p className={styles.shown} role="status">{labels.shown(shown.length, all.length)}</p>
      <div className={styles.scale}>
        <div className={styles.ticks} aria-hidden="true">
          {ticks.map(({ km, at }) => <span key={km} style={{ "--at": at } as CSSProperties}>{formatAmount(km, language)}</span>)}
        </div>
        {all.length >= LIMIT_FROM
          ? <LimitHandle limit={limit} label={labels.limit} value={limitLabel}
            onMove={(position, dragged) => setFilter((current) => ({ ...current, limitKm: moveLimit(all, current.limitKm, position, dragged) }))} />
          : <div className={styles.line} aria-hidden="true" />}
      </div>
    </div>

    {shown.length > 0 ? <ul className={styles.rows} data-drawn={drawn || undefined}>
      {visible.map((stay, index) => <StayRow key={stay.id} stay={stay} scale={scale} limit={limit} language={language} showEur={showEur}
        id={rowId(stay.id)} order={Math.min(index, DRAWN_IN_TURN)} drawn={drawn} open={openId === stay.id} details={details}
        hovered={hoveredId === stay.id} onHover={onHover} onPick={onPick} />)}
    </ul> : <div className={styles.message}>
      <p>{labels.none}</p>
      <button type="button" className={`${tok.ghost} ${tok.small}`} onClick={() => setFilter((current) => ({ ...current, limitKm: null }))}>
        <span className={tok.buttonLabel}>{labels.clear}</span>
      </button>
    </div>}

    {shown.length > firstRows || action ? <div className={styles.more}>
      {shown.length > firstRows ? <button type="button" className={styles.toggle} onClick={toggleRest}>
        {expanded ? labels.showLess : labels.showAll(shown.length)}
      </button> : null}
      {action}
    </div> : null}
  </div>;
}

type LimitHandleProps = { limit: number; label: string; value: string; onMove(position: number, dragged: boolean): void };

/** The most a night may cost, as a native range laid over the scale, so arrow keys and screen readers work by themselves. */
function LimitHandle({ limit, label, value, onMove }: LimitHandleProps) {
  /** Whether a finger or the mouse moves the handle; a key moves it a step at a time. */
  const dragged = useRef(false);
  return <input type="range" className={styles.handle} min={0} max={1000} step={1} value={Math.round(limit * 1000)} aria-label={label} aria-valuetext={value}
    onPointerDown={() => { dragged.current = true; }} onPointerUp={() => { dragged.current = false; }} onPointerCancel={() => { dragged.current = false; }}
    onKeyDown={() => { dragged.current = false; }} onChange={(event) => onMove(Number(event.target.value) / 1000, dragged.current)} />;
}

type RowProps = {
  stay: Accommodation;
  scale: PriceScale;
  limit: number;
  language: Language;
  showEur: boolean;
  id: string;
  order: number;
  drawn: boolean;
  open: boolean;
  hovered: boolean;
} & Pick<Props, "details" | "onHover" | "onPick">;

function StayRow({ stay, scale, limit, language, showEur, id, order, drawn, open, hovered, details, onHover, onPick }: RowProps) {
  const labels = text[language].destinationPage.stays;
  /** Rows that come later, through a filter, do not wait for their turn. */
  const [inTurn] = useState(!drawn);
  const { minKm, maxKm } = stay.pricePerNight;
  const from = scalePosition(scale, minKm);
  const to = scalePosition(scale, maxKm);
  const within = to > from ? Math.min(1, Math.max(0, (limit - from) / (to - from))) : 1;
  const distance = formatDistance(stay.distanceKm, language);
  const type = labels.types[stay.type] ?? stay.type;

  return <li className={styles.item} data-open={open || undefined}>
    <button id={id} type="button" className={styles.row} data-hovered={hovered || undefined}
      aria-expanded={details ? open : undefined} aria-controls={open ? `${id}-details` : undefined}
      onMouseEnter={() => onHover?.(stay.id)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(stay.id)} onBlur={() => onHover?.(null)}
      onClick={() => onPick(stay.id)}>
      <span className={styles.name}>{stay.name}</span>
      <span className={styles.meta}>{distance ? `${type}, ${distance}` : type}</span>
      <span className={styles.track} aria-hidden="true">
        <span className={styles.bar} style={{ "--from": from, "--to": to, "--within": within, "--turn": inTurn ? order : 0 } as CSSProperties} />
      </span>
      <span className={styles.price}>{formatKmRange({ min: minKm, max: maxKm }, language)}</span>
      {showEur ? <span className={styles.eur}>{formatEurRange({ min: toEur(minKm), max: toEur(maxKm) }, language)}</span> : null}
      <svg className={styles.open} data-inside={details ? "" : undefined} width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
    {open && details ? <div id={`${id}-details`} className={styles.details}>{details(stay)}</div> : null}
  </li>;
}
