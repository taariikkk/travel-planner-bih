"use client";

import { type FormEvent, type RefObject, useEffect, useRef, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { FormProblem } from "../../components/budget/form-problem";
import { KmField, kmErrorText } from "../../components/budget/km-field";
import { useSending } from "../../components/budget/use-sending";
import { useLanguage } from "../../components/language-provider";
import { MagneticButton } from "../../components/tok/magnetic-link";
import tok from "../../components/tok/tok.module.css";
import { Stepper } from "../../components/trips/stepper";
import { ChosenTrip, TripStep } from "../../components/trips/trip-chooser";
import chooser from "../../components/trips/trip-chooser.module.css";
import form from "../../components/trips/trip-form.module.css";
import { STAYS_ANCHOR } from "../../lib/accommodations";
import type { Accommodation, TripSummary } from "../../lib/api";
import { BUDGET_LIMITS, type ChangeProblem, parseKm } from "../../lib/budget";
import { formatAmount, formatKm, text } from "../../lib/i18n";
import type { NightRange } from "../../lib/trip-nights";
import { STAY_LIMITS, stayCost, stayDescription, suggestNights, suggestRooms } from "../../lib/stay-cost";
import { draftFromDestination, type PlannableDestination } from "../../lib/trips";
import { expenseAdder, useSessionExpiry } from "../../trips/trip-api";
import { StayNightsFields, useStayNights } from "./stay-nights";
import styles from "./add-to-plan.module.css";

export type PricedStay = Pick<Accommodation, "id" | "name" | "type" | "latitude" | "longitude" | "pricePerNight">;

type Props = {
  stay: PricedStay;
  destination: PlannableDestination;
  /** Where the last thing from this page went: the next one most likely goes to the same trip. */
  lastTrip: TripSummary | null;
  titleId: string;
  /** Set while the form is being saved: the dialog stays, and no second request starts. */
  busyRef: RefObject<boolean>;
  onClose(): void;
  /** `nights` are the ones that went into the plan, or null when only the budget changed. */
  onAdded(trip: TripSummary, amountKm: number, nights: NightRange | null): void;
};

/** First the trip, then how long and in how many rooms, which together suggest the amount, and whether the plan gets the nights too. */
export function AddStayCost({ stay, destination, lastTrip, titleId, busyRef, onClose, onAdded }: Props) {
  const { title } = text[useLanguage()].destinationPage.stays.budget;
  return (
    <TripStep title={title(stay.name)} titleId={titleId} returnTo={`/destinations/${destination.slug}`} initial={draftFromDestination(destination)} lastTrip={lastTrip} busyRef={busyRef} onClose={onClose}>
      {(trip, back) => <StayCostForm trip={trip} stay={stay} destination={destination} titleId={titleId} busyRef={busyRef} {...back} onClose={onClose} onAdded={onAdded} />}
    </TripStep>
  );
}

type FormProps = Omit<Props, "lastTrip"> & {
  trip: TripSummary;
  onOther(): void;
  /** The trip was deleted in the meantime. */
  onGone(): void;
};

function StayCostForm({ trip, stay, destination, titleId, busyRef, onOther, onGone, onClose, onAdded }: FormProps) {
  const language = useLanguage();
  const labels = text[language].destinationPage.stays.budget;
  const { form: budgetForm } = text[language].budget;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(`/destinations/${destination.slug}#${STAYS_ANCHOR}`);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const [nights, setNights] = useState(() => suggestNights(trip, destination.id));
  const [rooms, setRooms] = useState(() => suggestRooms(trip.travelers));
  /** What the traveller wrote. Until then the amount follows the nights and the rooms, and afterwards it does not. */
  const [written, setWritten] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  /** Counts the submits that found the focus already on the wrong field, where moving it there says nothing. */
  const [refusals, setRefusals] = useState(0);
  const { pending, problem, send, clearProblem } = useSending();
  /** One for the whole form: it remembers an expense that was sent but never answered. */
  const [add] = useState(() => (token ? expenseAdder(token, trip.id) : null));
  const plan = useStayNights({ tripId: trip.id, stay, nights, onSessionExpired: expireSession, onGone });
  /** Why the nights did not go into the plan, or that they did when the expense did not. */
  const [planProblem, setPlanProblem] = useState<string | null>(null);

  // The list of trips that had the focus is gone. When the dialog opens with this form, it looks for `autofocus` by itself.
  useEffect(() => {
    headingRef.current?.setAttribute("autofocus", "");
    headingRef.current?.focus();
  }, []);

  const cost = stayCost(stay.pricePerNight, nights, rooms);
  const fixed = cost.minKm === cost.maxKm;
  const amount = written ?? formatAmount(cost.suggestedKm, language);
  const parsed = parseKm(amount, BUDGET_LIMITS.amountKm);
  const suggested = written === null || (parsed.ok && parsed.value === cost.suggestedKm);

  async function save(amountKm: number): Promise<ChangeProblem | null> {
    if (!add) {
      expireSession();
      return { kind: "session" };
    }
    const parts = rooms > 1 ? [labels.nightCount(nights), labels.roomCount(rooms)] : [labels.nightCount(nights)];
    busyRef.current = true;
    setPlanProblem(null);
    const planned = await plan.save();
    if (!planned.ok && "text" in planned) {
      busyRef.current = false;
      setPlanProblem(planned.text);
      return { kind: "unknown" };
    }
    const result = planned.ok
      ? await add({ category: "accommodation", amountKm, description: stayDescription(stay.name, parts, BUDGET_LIMITS.descriptionLength), dayNumber: null })
      : { ok: false as const, problem: { kind: planned.problem } };
    busyRef.current = false;
    if (result.ok) onAdded(trip, amountKm, planned.ok ? planned.nights : null);
    else if (result.problem.kind === "not-found") onGone();
    else {
      if (result.problem.kind === "session") expireSession();
      if (plan.isSaved()) setPlanProblem([labels.plan.saved, messages[result.problem.kind]].filter(Boolean).join(" "));
      return result.problem;
    }
    return null;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setChecked(true);
    clearProblem();
    if (parsed.ok) return void send(() => save(parsed.value));
    if (document.activeElement === amountRef.current) setRefusals((count) => count + 1);
    else amountRef.current?.focus();
  }

  const messages: Partial<Record<ChangeProblem["kind"], string>> = {
    invalid: budgetForm.errors.invalid,
    "expense-limit": budgetForm.errors.expenseLimit,
    unsure: budgetForm.errors.unsure,
  };

  return (
    <form className={form.form} noValidate onSubmit={onSubmit} aria-labelledby={titleId}>
      <div>
        <h2 ref={headingRef} id={titleId} tabIndex={-1} className={chooser.title}>{labels.title(stay.name)}</h2>
        <ChosenTrip trip={trip} busyRef={busyRef} onOther={onOther} />
      </div>

      <div className={styles.counts}>
        <Stepper label={labels.nights} value={nights} max={STAY_LIMITS.nights} onChange={setNights} />
        <Stepper label={labels.rooms} value={rooms} max={STAY_LIMITS.rooms} onChange={setRooms} />
      </div>

      <p className={styles.cost}>
        <span>{`${labels.nightCount(nights)} × ${labels.roomCount(rooms)}`}</span>{" "}
        <span className={styles.costRange}>{fixed ? formatKm(cost.maxKm, language) : labels.between(formatAmount(cost.minKm, language), formatKm(cost.maxKm, language))}</span>
      </p>

      <div>
        <KmField
          label={budgetForm.amount} value={amount} max={BUDGET_LIMITS.amountKm} checked={checked} inputRef={amountRef}
          onChange={(next) => { setRefusals(0); setWritten(next); }}
        />
        {/* The two take each other's place, so the form keeps its height while an amount is being written. */}
        {suggested
          ? <p className={styles.suggestion}>{fixed ? labels.approximate : labels.middle}</p>
          : <button type="button" className={styles.suggested} onClick={() => { setRefusals(0); setWritten(null); amountRef.current?.focus(); }}>{labels.useSuggested(formatKm(cost.suggestedKm, language))}</button>}
      </div>

      <StayNightsFields plan={plan} stay={stay} nights={nights} onAnswer={clearProblem} />

      <FormProblem text={problem && (planProblem ?? messages[problem] ?? budgetForm.errors.notSaved)} />
      <div className={form.actions}>
        {/* Always rendered, unlike the alert above, so a repeated error is still heard. */}
        <div role="alert" className={tok.visuallyHidden}>{refusals > 0 && !parsed.ok && <p key={refusals}>{kmErrorText(parsed.error, BUDGET_LIMITS.amountKm, language)}</p>}</div>
        <MagneticButton type="submit" pending={pending}>{pending ? budgetForm.saving : labels.button}</MagneticButton>
        <button type="button" className={form.quiet} disabled={pending} onClick={onClose}>{budgetForm.cancel}</button>
      </div>
    </form>
  );
}
