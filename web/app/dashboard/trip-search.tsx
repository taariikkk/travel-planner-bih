"use client";

import { type FocusEvent, type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { BihLocator } from "../components/bih-locator";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { RangeCalendar } from "../components/trips/range-calendar";
import { TripDialog } from "../components/trips/trip-dialog";
import { SEARCH_QUERY_MAX, useDestinationSearch } from "../components/trips/use-destination-search";
import type { SavedPlace } from "../lib/api";
import { choiceDays, type DateChoice, isRange } from "../lib/calendar";
import { isSavedTown } from "../lib/dashboard";
import { formatDestinationType, formatLocation, formatTripDates, type Language, text } from "../lib/i18n";
import { searchQueryReady } from "../lib/trips";
import styles from "./trip-search.module.css";
import { useMedia } from "./use-media";
import type { SearchTarget, TripSearchState } from "./use-trip-search";

/** From here on the calendar hangs under the field with two months; below it comes from the foot of the screen (same width in the CSS). */
const HANGS = "(min-width: 720px)";
const MOST_OPTIONS = 6;

type Props = {
  search: TripSearchState;
  saved: readonly SavedPlace[];
  /** Suggested to somebody who has typed nothing yet, after the saved ones. */
  curated: readonly SearchTarget[];
  /** Days of the trips that already have dates. */
  busy: ReadonlySet<string>;
  today: string;
  onStart(where: SearchTarget, when: DateChoice): void;
};

function suggestions(saved: readonly SavedPlace[], curated: readonly SearchTarget[]): SearchTarget[] {
  const all = [...saved.filter(isSavedTown).map(({ destination }) => destination), ...curated];
  return all.filter((one, index) => all.findIndex(({ id }) => id === one.id) === index).slice(0, MOST_OPTIONS);
}

function describeDates(when: DateChoice, language: Language): string {
  if (when === null) return text[language].dashboard.search.addDates;
  return isRange(when)
    ? formatTripDates(when.start, when.end ?? when.start, choiceDays(when), language)
    : formatTripDates(null, null, when.dayCount, language);
}

/** Where to, from when to when, and on to the form of a new trip. */
export function TripSearch({ search, saved, curated, busy, today, onStart }: Props) {
  const language = useLanguage();
  const labels = text[language].dashboard;
  const { form } = text[language].trips;
  const id = useId();
  const hangs = useMedia(HANGS);
  const input = useRef<HTMLInputElement>(null);
  const dates = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLFormElement>(null);
  /** Where the focus goes once the calendar has closed. */
  const after = useRef<"submit" | "input" | "dates" | null>(null);
  const [highlighted, setHighlighted] = useState(-1);
  const [refused, setRefused] = useState(false);

  const { words, where, when, panel } = search;
  const query = where ? "" : words.trim();
  const listing = panel === "list";
  const asking = listing && searchQueryReady(query);
  const answer = useDestinationSearch(query, asking);
  const options: readonly SearchTarget[] = query === "" ? suggestions(saved, curated) : answer?.items.slice(0, MOST_OPTIONS) ?? [];
  const expanded = listing && options.length > 0;
  // Typed words mean the first match; before that nothing is picked for the traveller.
  const active = Math.min(highlighted < 0 && query !== "" ? 0 : highlighted, options.length - 1);
  const status = !asking || expanded ? "" : !answer ? form.searching : answer.failed ? form.searchError : form.noResults;
  const savedIds = new Set(saved.map(({ destinationId }) => destinationId));
  const calendarOpen = panel === "calendar";

  // The field has moved to another part of the page while somebody was typing.
  const [wasTyping] = useState(listing);
  useEffect(() => {
    if (wasTyping) input.current?.focus();
  }, [wasTyping]);

  useEffect(() => {
    if (calendarOpen) return;
    const target = { submit: box.current?.querySelector<HTMLElement>('[type="submit"]'), input: input.current, dates: dates.current, none: null }[after.current ?? "none"];
    after.current = null;
    target?.focus();
  }, [calendarOpen]);

  function choose(target: SearchTarget) {
    setRefused(false);
    setHighlighted(-1);
    if (when !== null) box.current?.querySelector<HTMLElement>('[type="submit"]')?.focus();
    search.choose(target);
  }

  function closeCalendar(next: "submit" | "input" | "dates") {
    after.current = next;
    search.hide("calendar");
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (where && when) return onStart(where, when);
    if (where) return search.show("calendar");
    setRefused(true);
    input.current?.focus();
    search.show("list");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && expanded && active >= 0) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === "Escape" && listing) {
      event.preventDefault();
      search.hide("list");
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!listing) return search.show("list");
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (options.length > 0) setHighlighted(active < 0 ? (step > 0 ? 0 : options.length - 1) : (active + step + options.length) % options.length);
    }
  }

  const calendar = (months: 1 | 2) => (
    <RangeCalendar value={when} busy={busy} today={today} months={months} onChange={search.setWhen} onDone={() => closeCalendar(where ? "submit" : "input")} />
  );

  return (
    <div className={styles.box}>
      <form ref={box} className={styles.search} aria-label={labels.search.label} autoComplete="off" noValidate data-ready={(where !== null && when !== null) || undefined} onSubmit={onSubmit}>
        <div className={styles.where}>
          <label htmlFor={`${id}-where`}>{labels.search.where}</label>
          <input
            ref={input} id={`${id}-where`} type="text" role="combobox" aria-expanded={expanded} aria-controls={`${id}-list`} aria-autocomplete="list"
            aria-activedescendant={expanded && active >= 0 ? `${id}-option-${active}` : undefined} aria-describedby={refused ? `${id}-refused` : undefined}
            autoComplete="off" spellCheck={false} maxLength={SEARCH_QUERY_MAX} placeholder={labels.search.wherePlaceholder} value={words}
            onChange={(event) => { setRefused(false); setHighlighted(-1); search.write(event.target.value); }}
            onKeyDown={onKeyDown} onFocus={() => search.show("list")} onClick={() => search.show("list")} onBlur={() => search.hide("list")}
          />
          {listing && (expanded || status) && (
            <div className={styles.list}>
              {expanded && (
                <ul id={`${id}-list`} role="listbox" aria-label={labels.search.suggestions}>
                  {options.map((option, index) => (
                    <li
                      key={option.id} id={`${id}-option-${index}`} role="option" aria-selected={index === active} className={styles.option}
                      // The field keeps its focus, and the choice waits for the click: a tap must not reach the calendar that opens under it.
                      onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}
                      onPointerMove={() => setHighlighted(index)} onClick={() => choose(option)}
                    >
                      <span className={styles.locator}><BihLocator place={option} /></span>
                      <span className={styles.optionWords}>
                        <b>{option.name}</b>
                        <small>{[formatDestinationType(option.type, language), formatLocation(option.region, language), savedIds.has(option.id) && labels.search.savedNote].filter(Boolean).join(", ")}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {status && <p role="status" className={styles.status}>{status}</p>}
            </div>
          )}
        </div>

        <div className={styles.when}>
          <span id={`${id}-when`} className={styles.name}>{labels.search.when}</span>
          <button
            ref={dates} id={`${id}-dates`} type="button" aria-haspopup="dialog" aria-expanded={calendarOpen} aria-labelledby={`${id}-when ${id}-dates`} data-empty={when === null || undefined}
            onClick={() => (calendarOpen ? closeCalendar("dates") : search.show("calendar"))}
          >
            {describeDates(when, language)}
          </button>
        </div>

        <MagneticButton type="submit" className={styles.go}>{labels.search.submit}</MagneticButton>
        {calendarOpen && hangs && (
          <Hanging label={labels.calendar.title} opener={dates} onLeave={() => search.hide("calendar")} onEscape={() => closeCalendar("dates")}>{calendar(2)}</Hanging>
        )}
      </form>
      <div role="alert">{refused && <p id={`${id}-refused`} className={styles.refused}>{labels.search.chooseFirst}</p>}</div>

      <TripDialog open={calendarOpen && !hangs} onClose={() => closeCalendar("dates")} labelledBy={`${id}-calendar`}>
        <h2 id={`${id}-calendar`} className={styles.sheetTitle}>{labels.calendar.title}</h2>
        {calendar(1)}
      </TripDialog>
    </div>
  );
}

type HangingProps = { label: string; opener: React.RefObject<HTMLElement | null>; onLeave(): void; onEscape(): void; children: React.ReactNode };

/** The calendar under the field. It is not modal: a press or a Tab outside of it closes it and goes where it was meant to. */
function Hanging({ label, opener, onLeave, onEscape, children }: HangingProps) {
  const box = useRef<HTMLDivElement>(null);
  const leave = useRef(onLeave);
  useEffect(() => { leave.current = onLeave; });

  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
    const onPointerDown = ({ target }: PointerEvent) => {
      // The button that opened it closes it by itself.
      if (target instanceof Node && !box.current?.contains(target) && !opener.current?.contains(target)) leave.current();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [opener]);

  function onBlur({ relatedTarget, currentTarget }: FocusEvent<HTMLDivElement>) {
    if (relatedTarget && relatedTarget !== opener.current && !currentTarget.contains(relatedTarget)) onLeave();
  }

  return (
    <div
      ref={box} role="dialog" aria-label={label} className={styles.hanging} onBlur={onBlur}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onEscape();
      }}
    >
      {children}
    </div>
  );
}
