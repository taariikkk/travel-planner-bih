"use client";

import { type ChangeEvent, type KeyboardEvent, useId, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import type { ItineraryDetails, ItineraryItem } from "../../lib/api";
import { text } from "../../lib/i18n";
import { defaultDuration, formatClock, formatDuration, ITINERARY_LIMITS, normalizeNotes, normalizeTitle, stepDuration } from "../../lib/itinerary";
import { detailsOf } from "../../lib/itinerary-sync";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./itinerary.module.css";

type Props = {
  id: string;
  item: ItineraryItem;
  onEdit(details: ItineraryDetails): void;
  onDone(): void;
};

/**
 * Details of an item, in place below its name. There is no save button: what is entered shows at once and is
 * sent when the traveller pauses. The text fields keep their own copy, because the server trims its answers and
 * a space at the end of a half-written sentence must not disappear.
 */
export function ItemEditor({ id, item, onEdit, onDone }: Props) {
  const labels = text[useLanguage()].trips.itinerary;
  const ids = useId();
  const [title, setTitle] = useState(item.title ?? "");
  const [time, setTime] = useState(formatClock(item.startTime));
  const [notes, setNotes] = useState(item.notes ?? "");
  const minutes = item.durationMinutes ?? defaultDuration(item);
  const duration = formatDuration(minutes);
  const titleMissing = item.place === null && normalizeTitle(title) === null;

  const patch = (change: Partial<ItineraryDetails>) => onEdit({ ...detailsOf(item), ...change });

  function changeTitle(value: string) {
    setTitle(value);
    const next = normalizeTitle(value);
    // An item always has a name: an empty field keeps the last one until something is written.
    if (next) patch({ title: next });
  }

  function changeTime(event: ChangeEvent<HTMLInputElement>) {
    setTime(event.target.value);
    // While only the hour is typed the field reads as empty, which does not mean "no time".
    if (!event.target.validity.badInput) patch({ startTime: event.target.value || null });
  }

  function clearTime() {
    setTime("");
    patch({ startTime: null });
    document.getElementById(`${ids}-time`)?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    event.stopPropagation();
    onDone();
  }

  return (
    <div id={id} className={styles.editor} onKeyDown={onKeyDown}>
      {item.place === null && (
        <div className={styles.field}>
          <label htmlFor={`${ids}-title`}>{labels.editor.title}</label>
          <input
            id={`${ids}-title`} className={styles.input} value={title} maxLength={ITINERARY_LIMITS.titleLength} autoComplete="off"
            aria-invalid={titleMissing || undefined} aria-describedby={titleMissing ? `${ids}-title-error` : undefined}
            onChange={(event) => changeTitle(event.target.value)}
          />
          {titleMissing && <p id={`${ids}-title-error`} className={styles.fieldError}>{labels.editor.titleRequired}</p>}
        </div>
      )}
      <div className={styles.editorRow}>
        <div className={styles.field} role="group" aria-labelledby={`${ids}-duration`}>
          <span id={`${ids}-duration`} className={styles.fieldLabel}>{labels.editor.duration}</span>
          <div className={styles.stepper}>
            <button
              type="button" className={styles.round} aria-label={labels.editor.shorter} aria-disabled={minutes <= ITINERARY_LIMITS.minMinutes || undefined}
              onClick={() => { if (minutes > ITINERARY_LIMITS.minMinutes) patch({ durationMinutes: stepDuration(minutes, -1) }); }}
            >
              <ItineraryIcon name="minus" />
            </button>
            <output className={styles.stepperValue}>{item.durationMinutes === null ? labels.about(duration) : duration}</output>
            <button
              type="button" className={styles.round} aria-label={labels.editor.longer} aria-disabled={minutes >= ITINERARY_LIMITS.maxMinutes || undefined}
              onClick={() => { if (minutes < ITINERARY_LIMITS.maxMinutes) patch({ durationMinutes: stepDuration(minutes, 1) }); }}
            >
              <ItineraryIcon name="plus" />
            </button>
          </div>
          {item.durationMinutes !== null && <button type="button" className={styles.quiet} onClick={() => patch({ durationMinutes: null })}>{labels.editor.estimate}</button>}
        </div>
        <div className={styles.field}>
          <label htmlFor={`${ids}-time`}>{labels.editor.time}</label>
          <input id={`${ids}-time`} type="time" className={styles.input} value={time} onChange={changeTime} />
          {item.startTime !== null && <button type="button" className={styles.quiet} onClick={clearTime}>{labels.editor.clearTime}</button>}
        </div>
      </div>
      <div className={styles.field}>
        <label htmlFor={`${ids}-notes`}>{labels.editor.notes}</label>
        <textarea
          id={`${ids}-notes`} className={styles.input} rows={2} maxLength={ITINERARY_LIMITS.notesLength} placeholder={labels.editor.notesPlaceholder}
          value={notes} onChange={(event) => { setNotes(event.target.value); patch({ notes: normalizeNotes(event.target.value) }); }}
        />
      </div>
      <button type="button" className={styles.done} onClick={onDone}>{labels.editor.done}</button>
    </div>
  );
}
