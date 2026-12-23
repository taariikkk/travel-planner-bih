"use client";

import { motion, useReducedMotion } from "motion/react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { apiFetch, type DestinationSearchItem, type DestinationSearchResponse } from "../../lib/api";
import { text } from "../../lib/i18n";
import {
  addDestinationChoice, focusAfterRemoval, moveDestinationChoice, onlyChosenFound, searchChoices, searchQueryReady, TRIP_LIMITS,
  type TripDestinationChoice,
} from "../../lib/trips";
import { useLanguage } from "../language-provider";
import { springSnappy } from "../tok/motion-presets";
import tok from "../tok/tok.module.css";
import styles from "./trip-form.module.css";

type Props = { value: TripDestinationChoice[]; onChange(next: TripDestinationChoice[]): void };
type Search = { query: string; items: DestinationSearchItem[]; failed: boolean };
type ChipAction = "up" | "down" | "remove";

const DEBOUNCE_MS = 300;
/** Longer queries are rejected by /api/search. */
const QUERY_MAX = 100;

const ICONS: Record<ChipAction, string> = {
  up: "M12 19V6m-5.5 5L12 5.5 17.5 11",
  down: "M12 5v13m-5.5-5 5.5 5.5 5.5-5.5",
  remove: "m7 7 10 10M17 7 7 17",
};

/** The trip's stops in visiting order, and a search over the destinations to add the next one. */
export function DestinationPicker({ value, onChange }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.form;
  const reduce = useReducedMotion();
  const ids = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLOListElement>(null);
  /** Reordering moves DOM nodes and the browser drops their focus, so it is put back after the render. */
  const focusNext = useRef<{ id: string; action: ChipAction } | "input" | null>(null);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState<Search | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  /** The last change to the list, for screen readers; the list itself shows it. */
  const [announcement, setAnnouncement] = useState("");

  const query = input.trim();
  const full = value.length >= TRIP_LIMITS.destinations;
  const asking = searchQueryReady(query) && !full;
  // Only the answer to the words now in the field counts; an older one is as good as none.
  const answer = asking && search?.query === query ? search : null;
  const options = answer ? searchChoices(answer.items, value) : [];
  const showing = asking && !dismissed;
  const expanded = showing && options.length > 0;
  const active = Math.min(highlighted, options.length - 1);
  const optionId = (index: number) => `${ids}-option-${index}`;
  const status = !showing || expanded ? "" : !answer ? labels.searching : answer.failed ? labels.searchError
    : onlyChosenFound(answer.items, value) ? labels.alreadyChosen : labels.noResults;

  useEffect(() => {
    if (!asking) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query, language });
      apiFetch(`/api/search?${params}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Search failed (HTTP ${response.status})`);
          const { items } = await response.json() as DestinationSearchResponse;
          if (!controller.signal.aborted) setSearch({ query, items, failed: false });
        })
        .catch(() => {
          if (!controller.signal.aborted) setSearch({ query, items: [], failed: true });
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [asking, language, query]);

  useEffect(() => {
    if (expanded) resultsRef.current?.scrollIntoView({ block: "nearest" });
  }, [expanded]);

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "input") inputRef.current?.focus();
    else if (target) {
      const chip = [...chipsRef.current?.children ?? []].find((item) => item.getAttribute("data-id") === target.id);
      chip?.querySelector<HTMLButtonElement>(`[data-action="${target.action}"]`)?.focus();
    }
  }, [value]);

  function add(choice: TripDestinationChoice) {
    const next = addDestinationChoice(value, choice);
    // The last free place disables the field, so the focus moves on to what was just added.
    if (next.length >= TRIP_LIMITS.destinations) focusNext.current = { id: choice.id, action: "remove" };
    setInput("");
    setHighlighted(0);
    setAnnouncement(labels.destinationAdded(choice.name, next.length, next.length));
    onChange(next);
  }

  function move(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= value.length) return;
    focusNext.current = { id: value[index].id, action: offset < 0 ? "up" : "down" };
    setAnnouncement(labels.destinationMoved(value[index].name, target + 1, value.length));
    onChange(moveDestinationChoice(value, index, offset));
  }

  function remove(index: number) {
    const id = focusAfterRemoval(value, index);
    focusNext.current = id === null ? "input" : { id, action: "remove" };
    setAnnouncement(labels.destinationRemoved(value[index].name));
    onChange(value.filter((_, position) => position !== index));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      // Enter picks a destination here; it must never send the form around this field.
      event.preventDefault();
      if (expanded) add(options[active]);
    } else if (event.key === "Tab") {
      // Leaving by keyboard closes the results. A blur must not: pressing the save button would close them
      // under the pointer, the button would move before the release, and the click would be lost.
      setDismissed(true);
    } else if (event.key === "Escape" && showing) {
      // The first Escape closes the results, the next one the dialog.
      event.preventDefault();
      event.stopPropagation();
      setDismissed(true);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length > 0) {
      event.preventDefault();
      if (dismissed) setDismissed(false);
      else setHighlighted((active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    }
  }

  return (
    <fieldset className={styles.group} aria-describedby={`${ids}-hint`}>
      <legend>{labels.destinations}</legend>
      <p id={`${ids}-hint`} className={styles.hint}>{labels.destinationsHint(TRIP_LIMITS.destinations)}</p>

      {value.length > 0 && (
        <ol ref={chipsRef} className={styles.chips}>
          {value.map((item, index) => (
            <motion.li
              key={item.id} data-id={item.id} className={styles.chip}
              // Only a new order glides; the rest of the form growing above must not move the stops.
              layout={reduce ? false : "position"} layoutDependency={value} transition={springSnappy}
            >
              <span className={styles.chipNumber} aria-hidden="true">{index + 1}</span>
              <span className={styles.chipName}>{item.name}</span>
              <ChipButton action="up" label={labels.moveUp(item.name)} disabled={index === 0} onClick={() => move(index, -1)} />
              <ChipButton action="down" label={labels.moveDown(item.name)} disabled={index === value.length - 1} onClick={() => move(index, 1)} />
              <ChipButton action="remove" label={labels.remove(item.name)} onClick={() => remove(index)} />
            </motion.li>
          ))}
        </ol>
      )}

      <div className={styles.field}>
        <label htmlFor={`${ids}-search`}>{labels.addDestination}</label>
        <div className={styles.control} data-disabled={full || undefined}>
          <input
            ref={inputRef}
            id={`${ids}-search`}
            role="combobox"
            aria-expanded={expanded}
            aria-controls={`${ids}-results`}
            aria-autocomplete="list"
            aria-activedescendant={expanded ? optionId(active) : undefined}
            aria-describedby={full ? `${ids}-limit` : undefined}
            autoComplete="off"
            spellCheck={false}
            maxLength={QUERY_MAX}
            placeholder={labels.searchPlaceholder}
            disabled={full}
            value={input}
            onChange={(event) => { setInput(event.target.value); setDismissed(false); setHighlighted(0); }}
            onKeyDown={onKeyDown}
            onFocus={() => setDismissed(false)}
          />
        </div>
        {full && <p id={`${ids}-limit`} className={styles.hint}>{labels.destinationLimit(TRIP_LIMITS.destinations)}</p>}
        <div ref={resultsRef}>
          {expanded && (
            <ul id={`${ids}-results`} role="listbox" aria-label={labels.addDestination} className={styles.results}>
              {options.map((option, index) => (
                <li
                  key={option.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  className={styles.option}
                  // Keeps the focus in the field, ready for the next destination.
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerMove={() => setHighlighted(index)}
                  onClick={() => add(option)}
                >
                  {option.name}
                </li>
              ))}
            </ul>
          )}
        </div>
        <p role="status" className={styles.searchStatus}>{status}</p>
      </div>
      <p role="status" className={tok.visuallyHidden}>{announcement}</p>
    </fieldset>
  );
}

type ChipButtonProps = { action: ChipAction; label: string; disabled?: boolean; onClick(): void };

/** At either end of the list the button stays focusable and does nothing, so keyboard users keep their place. */
function ChipButton({ action, label, disabled = false, onClick }: ChipButtonProps) {
  return (
    <button type="button" className={styles.chipButton} data-action={action} aria-label={label} aria-disabled={disabled || undefined} onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d={ICONS[action]} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
