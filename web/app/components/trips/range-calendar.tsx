"use client";

import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  type Bounds, choiceDays, clampDate, canPick, type DateChoice, type DateRange, isRange, type Month, monthGrid, monthOf, moveDay, pickDay, previewRange, shiftMonth,
} from "../../lib/calendar";
import { formatLongDay, formatMonth, text, weekdaysFromMonday } from "../../lib/i18n";
import { maxStartDate, TRIP_LIMITS } from "../../lib/trips";
import { useLanguage } from "../language-provider";
import { MagneticButton } from "../tok/magnetic-link";
import styles from "./range-calendar.module.css";
import { Stepper } from "./stepper";

/** How long a trip is when only its length matters and nothing was chosen yet; the trip form starts with the same. */
const USUAL_DAYS = 3;
const ACTIVE_DAY = '[data-date][tabindex="0"]';

type Props = {
  value: DateChoice;
  /** Days of the other trips. */
  busy: ReadonlySet<string>;
  today: string;
  /** How many months stand beside each other. */
  months: 1 | 2;
  /** Called for every step, also for a departure that has no return yet. */
  onChange(value: DateChoice): void;
  onDone(): void;
};

const indexOf = ({ year, month }: Month) => year * 12 + month;

/** From when to when, or only how many days. A small bridge below the days grows an arch for each of them. */
export function RangeCalendar({ value, busy, today, months, onChange, onDone }: Props) {
  const language = useLanguage();
  const labels = text[language].dashboard.calendar;
  const root = useRef<HTMLDivElement>(null);
  const bounds = useMemo<Bounds>(() => ({ first: today, last: maxStartDate(today), days: TRIP_LIMITS.days }), [today]);
  const range = isRange(value) ? value : null;
  const loose = value !== null && !isRange(value);
  /** The dates that were chosen before the traveller said that only the length is known. */
  const [kept, setKept] = useState<DateRange | null>(range);
  /** The one day that Tab reaches; the arrows move it. */
  const [active, setActive] = useState(() => clampDate(range?.start ?? today, bounds));
  const [shown, setShown] = useState<Month>(() => monthOf(active));
  /** The day under the pointer, or the one the arrows came to, while the return is being chosen. */
  const [over, setOver] = useState<string | null>(null);
  /** The arrows can turn the page, so the focus follows the day after the render. */
  const [followed, setFollowed] = useState(0);

  // It opens on the chosen day. A dialog around it opens later and looks for `autofocus` by itself.
  useEffect(() => {
    const first = root.current?.querySelector<HTMLElement>(`${ACTIVE_DAY}, .${styles.loose} button`);
    first?.setAttribute("autofocus", "");
    first?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (followed > 0) root.current?.querySelector<HTMLElement>(ACTIVE_DAY)?.focus();
  }, [followed]);

  const isShown = (month: Month) => indexOf(month) >= indexOf(shown) && indexOf(month) < indexOf(shown) + months;
  const preview = previewRange(range, over, bounds);
  const count = loose ? choiceDays(value) : choiceDays(preview);
  const clash = preview !== null && [...busy].some((date) => date >= preview.start && date <= preview.end);
  const note = loose ? "" : range === null ? labels.pickStart
    : count === bounds.days ? labels.longest(bounds.days) : clash ? labels.clash : range.end === null ? labels.pickEnd : "";
  const atStart = indexOf(shown) <= indexOf(monthOf(bounds.first));
  const atEnd = indexOf(shown) + months - 1 > indexOf(monthOf(bounds.last));

  function pick(date: string) {
    if (!canPick(range, date, bounds)) return;
    setOver(null);
    setActive(date);
    onChange(pickDay(range, date, bounds));
  }

  function turn(by: 1 | -1) {
    const next = shiftMonth(shown, by);
    setShown(next);
    const month = monthOf(active);
    // The day that Tab reaches has to be on the page.
    if (indexOf(month) < indexOf(next) || indexOf(month) >= indexOf(next) + months) setActive(clampDate(monthGrid(next.year, next.month).dates[0], bounds));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const date = (event.target as HTMLElement).dataset.date;
    const next = date && moveDay(date, event.key, bounds);
    if (!next) return;
    event.preventDefault();
    setActive(next);
    if (range?.end === null) setOver(next);
    const month = monthOf(next);
    if (!isShown(month)) setShown(indexOf(month) < indexOf(shown) ? month : shiftMonth(month, 1 - months));
    setFollowed((times) => times + 1);
  }

  function onPointerOver(event: PointerEvent<HTMLDivElement>) {
    const date = (event.target as Element).closest<HTMLElement>("[data-date]")?.dataset.date;
    if (event.pointerType === "mouse" && date && range?.end === null) setOver(date);
  }

  function changeMode() {
    setOver(null);
    if (loose) return onChange(kept);
    setKept(range);
    onChange({ dayCount: range ? choiceDays(range) : USUAL_DAYS });
  }

  const turnButton = (by: 1 | -1, label: string, icon: string, off: boolean) => (
    <button type="button" className={styles.turn} data-side={by < 0 ? "left" : "right"} aria-label={label} aria-disabled={off || undefined} onClick={() => { if (!off) turn(by); }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d={icon} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );

  return (
    <div ref={root} className={styles.calendar} data-months={months}>
      {loose ? (
        <div className={styles.loose}>
          <Stepper label={labels.howLong} value={count} max={bounds.days} onChange={(dayCount) => onChange({ dayCount })} />
        </div>
      ) : (
        <div className={styles.pages}>
          {turnButton(-1, labels.previous, "m14.5 6-6 6 6 6", atStart)}
          {turnButton(1, labels.next, "m9.5 6 6 6-6 6", atEnd)}
          <div className={styles.months} onKeyDown={onKeyDown} onPointerOver={onPointerOver} onPointerLeave={() => setOver(null)}>
            {Array.from({ length: months }, (_, index) => shiftMonth(shown, index)).map((month) => (
              <MonthPage key={indexOf(month)} month={month} preview={preview} range={range} active={active} busy={busy} bounds={bounds} today={today} onPick={pick} />
            ))}
          </div>
        </div>
      )}

      <div className={styles.foot}>
        <Sketch days={count} />
        <div role="status" className={styles.words}>
          {count > 0 && <p className={styles.length}>{labels.length(count)}</p>}
          {note && <p className={styles.note}>{note}</p>}
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.quiet} onClick={changeMode}>{loose ? labels.knowDates : labels.noDates}</button>
          <MagneticButton size="sm" onClick={onDone}>{labels.done}</MagneticButton>
        </div>
      </div>
    </div>
  );
}

type MonthProps = {
  month: Month;
  preview: { start: string; end: string } | null;
  range: DateRange | null;
  active: string;
  busy: ReadonlySet<string>;
  bounds: Bounds;
  today: string;
  onPick(date: string): void;
};

function MonthPage({ month, preview, range, active, busy, bounds, today, onPick }: MonthProps) {
  const language = useLanguage();
  const labels = text[language].dashboard.calendar;
  const name = formatMonth(month, language);
  const { lead, dates } = monthGrid(month.year, month.month);

  return (
    <div>
      <p className={styles.name} aria-hidden="true">{name}</p>
      <div role="group" aria-label={name} className={styles.days}>
        {weekdaysFromMonday(language).map((weekday) => <span key={weekday} className={styles.weekday} aria-hidden="true">{weekday}</span>)}
        {dates.map((date, index) => {
          const from = date === preview?.start;
          const to = date === preview?.end;
          const inside = preview !== null && date >= preview.start && date <= preview.end;
          const words = [formatLongDay(date, language), date === today && labels.today, from && labels.start, to && range?.end && labels.end, busy.has(date) && labels.busy];
          return (
            <button
              key={date} type="button" className={styles.day} data-date={date} tabIndex={date === active ? 0 : -1} aria-label={words.filter(Boolean).join(", ")}
              aria-pressed={inside} aria-disabled={!canPick(range, date, bounds) || undefined} data-from={from || undefined} data-to={to || undefined}
              data-busy={busy.has(date) || undefined} data-today={date === today || undefined}
              style={index === 0 ? { gridColumnStart: lead + 1 } : undefined} onClick={() => onPick(date)}
            >
              <span>{index + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SKETCH = { width: 300, height: 46, widest: 58 };
const ARCH = "M7 45V31C7 20 28 13 50 13S93 20 93 31V45";
const place = (x: number, scale: number): CSSProperties => ({ transform: `translateX(${x.toFixed(1)}px) scaleX(${scale.toFixed(3)})` });

/** An arch for every day. All of them are always there, only moved and squeezed, so a new one slides the others aside. */
function Sketch({ days }: { days: number }) {
  const span = days > 0 ? Math.min(SKETCH.widest, SKETCH.width / days) : SKETCH.widest;
  return (
    <svg className={styles.sketch} viewBox={`0 0 ${SKETCH.width} ${SKETCH.height}`} aria-hidden="true">
      <g style={place((SKETCH.width - span * days) / 2, 1)}>
        <path d="M0 5H100" style={place(0, (span * days) / 100)} />
        {Array.from({ length: TRIP_LIMITS.days }, (_, index) => (
          <path key={index} d={ARCH} data-off={index >= days || undefined} style={place(Math.min(index, days) * span, index < days ? span / 100 : 0)} />
        ))}
      </g>
    </svg>
  );
}
