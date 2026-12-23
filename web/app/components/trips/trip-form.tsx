"use client";

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { TripDetails, TripRequest } from "../../lib/api";
import { text } from "../../lib/i18n";
import {
  emptyTripForm, endDateFor, formFromTrip, localToday, maxStartDate, type RemovedDays, setKnowsDates, TRIP_LIMITS,
  type TripFormErrors, type TripFormProblem, type TripFormState, tripRequestFromForm, validateTripForm,
} from "../../lib/trips";
import { useLanguage } from "../language-provider";
import { MagneticButton } from "../tok/magnetic-link";
import tok from "../tok/tok.module.css";
import { DestinationPicker } from "./destination-picker";
import styles from "./trip-form.module.css";

type Props = {
  /** The trip being edited; without it the form creates a new one. */
  trip?: TripDetails;
  /** What a new trip starts with; ignored while editing. */
  initial?: TripFormState;
  /** Id for the form's heading, which names the dialog around it. */
  titleId: string;
  /**
   * Resolves to null once the trip is saved, or to what went wrong. A `session` problem is the caller's to handle.
   * `confirmed` holds the planned days the traveller agreed to delete, after a `removed-days` answer.
   */
  submit(request: TripRequest, confirmed: RemovedDays | null): Promise<TripFormProblem | null>;
  onCancel(): void;
};

/** Name, dates or a day count, travellers and destinations; the same form creates and edits a trip. */
export function TripForm({ trip, initial, titleId, submit, onCancel }: Props) {
  const labels = text[useLanguage()].trips.form;
  const ids = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  /** `pending` blocks the next render's submit, this one blocks a second submit before that render. */
  const sending = useRef(false);
  const switchedView = useRef(false);
  const [state, setState] = useState<TripFormState>(() => (trip ? formFromTrip(trip) : initial ?? emptyTripForm()));
  const [today] = useState(() => localToday(new Date()));
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<TripFormProblem["kind"] | null>(null);
  const [removedDays, setRemovedDays] = useState<RemovedDays | null>(null);
  /** The trip changed while the warning was open, so the warning is not the one just confirmed. */
  const [warningChanged, setWarningChanged] = useState(false);
  /** Counts the submits that found the focus already on the wrong field, where moving it there says nothing. */
  const [refusals, setRefusals] = useState(0);

  const errors: TripFormErrors = checked ? validateTripForm(state, today) : {};
  const update = (change: Partial<TripFormState>) => {
    setRefusals(0);
    setState((current) => ({ ...current, ...change }));
  };

  // The form and the warning replace each other, so the focus follows to the heading of the new one.
  useEffect(() => {
    if (switchedView.current) headingRef.current?.focus();
    switchedView.current = false;
  }, [removedDays]);

  function showRemovedDays(next: RemovedDays | null) {
    switchedView.current = true;
    setProblem(null);
    setWarningChanged(next !== null && removedDays !== null);
    setRemovedDays(next);
  }

  async function send(confirmed: RemovedDays | null) {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setProblem(null);
    const result = await submit(tripRequestFromForm(state, confirmed !== null), confirmed);
    // Saved, or on the way to login: the page is about to change, so the form stays closed to another submit.
    if (!result || result.kind === "session") return;
    sending.current = false;
    setPending(false);
    if (result.kind === "removed-days") return showRemovedDays(result.days);
    setProblem(result.kind);
  }

  /** Moving the focus reads the field with its error; a field that already has it needs the error said aloud. */
  function pointOut(field: HTMLInputElement | null) {
    if (field && document.activeElement === field) setRefusals((count) => count + 1);
    else field?.focus();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    setChecked(true);
    setProblem(null);
    const found = validateTripForm(state, today);
    if (found.title) return pointOut(titleRef.current);
    if (found.dates) return pointOut(startRef.current);
    void send(null);
  }

  const problemText = problem === null ? null : {
    "planned-days": labels.errors.unknown,
    "removed-days": labels.errors.unknown,
    session: labels.errors.unknown,
    unknown: labels.errors.unknown,
    invalid: labels.errors.invalid,
    "trip-limit": labels.errors.tripLimit,
    "destination-limit": labels.destinationLimit(TRIP_LIMITS.destinations),
    "not-found": labels.errors.tripGone,
    "destination-not-found": labels.errors.destinationGone,
  }[problem];
  const alert = (
    <div role="alert">
      {problemText && <p className={styles.problem}><span className={styles.problemMark} aria-hidden="true">!</span><span>{problemText}</span></p>}
    </div>
  );

  if (removedDays) {
    return (
      <div className={styles.form}>
        <h2 ref={headingRef} id={titleId} tabIndex={-1} aria-describedby={`${ids}-warning`} className={styles.title}>{labels.plannedDays.title}</h2>
        <p id={`${ids}-warning`} className={styles.warning}>{warningChanged && `${labels.plannedDays.changed} `}{labels.plannedDays.warning(removedDays.first, removedDays.last, removedDays.itemCount)}</p>
        {alert}
        <div className={styles.actions}>
          <MagneticButton pending={pending} onClick={() => void send(removedDays)}>{pending ? labels.saving : labels.plannedDays.confirm}</MagneticButton>
          <button type="button" className={styles.quiet} disabled={pending} onClick={() => showRemovedDays(null)}>{labels.plannedDays.back}</button>
        </div>
      </div>
    );
  }

  const titleError = errors.title && { required: labels.errors.titleRequired, tooLong: labels.errors.titleTooLong(TRIP_LIMITS.titleLength) }[errors.title];
  const datesError = errors.dates && {
    missing: labels.errors.datesMissing,
    order: labels.errors.datesOrder,
    range: labels.errors.datesRange,
    tooLong: labels.errors.datesTooLong(TRIP_LIMITS.days),
  }[errors.dates];
  const latestStart = maxStartDate(today);
  const dateInput = (key: "startDate" | "endDate", label: string, min: string, max: string) => (
    <div className={styles.field}>
      <label htmlFor={`${ids}-${key}`}>{label}</label>
      <div className={styles.control} data-invalid={datesError ? "" : undefined}>
        <input
          ref={key === "startDate" ? startRef : undefined} id={`${ids}-${key}`} type="date" min={min} max={max} value={state[key]}
          aria-invalid={datesError ? true : undefined} aria-describedby={datesError ? `${ids}-dates-error` : undefined}
          onChange={(event) => update({ [key]: event.target.value })}
        />
      </div>
    </div>
  );

  return (
    <form className={styles.form} noValidate onSubmit={onSubmit} aria-labelledby={titleId}>
      <h2 ref={headingRef} id={titleId} tabIndex={-1} className={styles.title}>{trip ? labels.editTitle : labels.createTitle}</h2>

      <div className={styles.field}>
        <label htmlFor={`${ids}-name`}>{labels.name}</label>
        <div className={styles.control} data-invalid={titleError ? "" : undefined}>
          <input
            ref={titleRef} id={`${ids}-name`} required autoComplete="off" placeholder={labels.namePlaceholder} value={state.title}
            aria-invalid={titleError ? true : undefined} aria-describedby={titleError ? `${ids}-name-error` : undefined}
            onChange={(event) => update({ title: event.target.value })}
          />
        </div>
        {titleError && <p id={`${ids}-name-error`} className={styles.fieldError}>{titleError}</p>}
      </div>

      <fieldset className={styles.group}>
        <legend>{labels.when}</legend>
        <div className={styles.switch} data-second={state.knowsDates ? undefined : ""}>
          <span className={styles.switchThumb} aria-hidden="true" />
          {([[true, labels.knowDates], [false, labels.noDates]] as const).map(([knowsDates, label]) => (
            <button
              key={label} type="button" className={styles.switchOption} aria-pressed={state.knowsDates === knowsDates}
              onClick={() => { if (state.knowsDates !== knowsDates) setState((current) => setKnowsDates(current, knowsDates)); }}
            >
              {label}
            </button>
          ))}
        </div>
        {state.knowsDates ? (
          <>
            <div className={styles.dates}>
              {dateInput("startDate", labels.from, TRIP_LIMITS.minStartDate, latestStart)}
              {dateInput("endDate", labels.to, state.startDate || TRIP_LIMITS.minStartDate, endDateFor(state.startDate || latestStart, TRIP_LIMITS.days))}
            </div>
            {datesError && <p id={`${ids}-dates-error`} className={styles.fieldError}>{datesError}</p>}
          </>
        ) : (
          <Stepper label={labels.days} value={state.dayCount} max={TRIP_LIMITS.days} onChange={(dayCount) => update({ dayCount })} />
        )}
      </fieldset>

      <Stepper label={labels.travelers} value={state.travelers} max={TRIP_LIMITS.travelers} onChange={(travelers) => update({ travelers })} />

      <DestinationPicker value={state.destinations} onChange={(destinations) => update({ destinations })} />

      {alert}
      <div className={styles.actions}>
        {/* Always rendered, unlike the alert above, so a repeated error is still heard. */}
        <div role="alert" className={tok.visuallyHidden}>{refusals > 0 && <p key={refusals}>{titleError || datesError}</p>}</div>
        <MagneticButton type="submit" pending={pending}>{pending ? labels.saving : trip ? labels.save : labels.create}</MagneticButton>
        <button type="button" className={styles.quiet} disabled={pending} onClick={onCancel}>{labels.cancel}</button>
      </div>
    </form>
  );
}

type StepperProps = { label: string; value: number; max: number; onChange(next: number): void };

/** A count from 1 to `max`. At a bound the button stays focusable, so keyboard users keep their place. */
function Stepper({ label, value, max, onChange }: StepperProps) {
  const labels = text[useLanguage()].trips.form;
  const labelId = useId();
  const step = (offset: -1 | 1, name: string, icon: string) => {
    const next = value + offset;
    const outside = next < 1 || next > max;
    return (
      <button type="button" className={styles.step} aria-label={name} aria-disabled={outside || undefined} onClick={() => { if (!outside) onChange(next); }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d={icon} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    );
  };
  return (
    <div role="group" aria-labelledby={labelId} className={styles.stepper}>
      <span id={labelId} className={styles.stepperLabel}>{label}</span>
      {step(-1, labels.fewer(label), "M6 12h12")}
      <output className={styles.stepperValue}>{value}</output>
      {step(1, labels.more(label), "M6 12h12M12 6v12")}
    </div>
  );
}
