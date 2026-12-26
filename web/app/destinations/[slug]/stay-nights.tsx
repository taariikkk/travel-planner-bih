"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { Stepper } from "../../components/trips/stepper";
import type { TripAccommodation, TripDay } from "../../lib/api";
import { text } from "../../lib/i18n";
import { firstNightFor, type NightRange, otherStays, planStay } from "../../lib/trip-nights";
import type { TripProblem } from "../../lib/trips";
import { changeItinerary, getTrip } from "../../trips/trip-api";
import styles from "./add-to-plan.module.css";

type Load = { status: "loading" | "error" } | { status: "ready"; days: readonly TripDay[] };
/** `nights` is null when the plan was left alone. `text` is what the form says instead of saving. */
type Saved = { ok: true; nights: NightRange | null } | { ok: false; problem: "session" | "not-found" } | { ok: false; text: string };

type Options = {
  tripId: string;
  stay: TripAccommodation;
  /** How many nights the traveller pays for. */
  nights: number;
  onSessionExpired(): void;
  /** The trip was deleted in the meantime. */
  onGone(): void;
};

/** The nights of a stay in the plan of a trip, beside its price in the budget. Only for those who ask for it. */
export function useStayNights({ tripId, stay, nights, onSessionExpired, onGone }: Options) {
  const labels = text[useLanguage()].destinationPage.stays.budget.plan;
  const { token } = useAuth();
  const [wanted, setWanted] = useState(false);
  /** The days are read once they are first needed, so that whoever only wants the budget waits for nothing. */
  const [asked, setAsked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [chosenFirst, setFirst] = useState<number | null>(null);
  /** What an earlier try of this form already put in the plan; `load` still holds the days from before it. */
  const earlier = useRef<NightRange | null>(null);

  const sessionExpired = useEffectEvent(onSessionExpired);
  const gone = useEffectEvent(onGone);

  useEffect(() => {
    if (!asked) return;
    if (!token) return sessionExpired();
    const controller = new AbortController();
    getTrip(token, tripId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        earlier.current = null;
        if (result.ok) setLoad({ status: "ready", days: result.data.days });
        else if (result.problem.kind === "session") sessionExpired();
        else if (result.problem.kind === "not-found") gone();
        else setLoad({ status: "error" });
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) throw reason;
      });
    return () => controller.abort();
  }, [asked, attempt, token, tripId]);

  const days = load.status === "ready" ? load.days : [];
  const first = Math.min(chosenFirst ?? firstNightFor(days, stay.id), Math.max(1, days.length));
  /** The trip may end before the stay does. */
  const range: NightRange = { first, count: Math.min(nights, days.length - first + 1) };

  function read() {
    setLoad({ status: "loading" });
    setAttempt((count) => count + 1);
  }

  function failed({ kind }: TripProblem): Saved {
    if (kind === "session" || kind === "not-found") return { ok: false, problem: kind };
    if (kind === "accommodation-not-found") return { ok: false, text: labels.stayGone };
    if (kind !== "day-not-found") return { ok: false, text: labels.notSaved };
    read();
    return { ok: false, text: labels.changed };
  }

  /** Before the expense: sent twice the nights are the same, and an expense would be there twice. */
  async function save(): Promise<Saved> {
    const next = wanted ? range : null;
    if (next && load.status !== "ready") return { ok: false, text: labels.notReady };
    const before = earlier.current;
    const same = next?.first === before?.first && next?.count === before?.count;
    if (same) return { ok: true, nights: next };
    if (!token) return { ok: false, problem: "session" };
    const result = await changeItinerary(token, tripId, { kind: "nights", nights: planStay(days, stay, next, before) });
    if (!result.ok) return failed(result.problem);
    earlier.current = next;
    return { ok: true, nights: next };
  }

  return {
    wanted, load, range, setFirst, save, retry: read,
    setWanted(next: boolean) {
      setWanted(next);
      if (next) setAsked(true);
    },
    /** Whether the plan has the nights although the form is still open. */
    isSaved: () => earlier.current !== null,
  };
}

type Props = {
  plan: ReturnType<typeof useStayNights>;
  stay: TripAccommodation;
  nights: number;
  /** The traveller has answered what the form complained about. */
  onAnswer(): void;
};

/** Asks whether the nights go into the plan too, and from which day on. */
export function StayNightsFields({ plan: { wanted, setWanted, load, range, setFirst, retry }, stay, nights, onAnswer }: Props) {
  const language = useLanguage();
  const labels = text[language].destinationPage.stays.budget.plan;
  const { span, replaces } = text[language].trips.itinerary.stays;
  const { first, count } = range;
  const replaced = load.status === "ready" ? otherStays(load.days, first, count, stay.id) : [];

  return (
    <div className={styles.plan}>
      <label className={styles.planToggle}>
        <input type="checkbox" checked={wanted} onChange={(event) => { onAnswer(); setWanted(event.target.checked); }} />
        <span>{labels.toggle}</span>
      </label>
      {wanted && load.status === "ready" && load.days.length > 1 && <Stepper label={labels.first} value={first} max={load.days.length} onChange={setFirst} />}
      {wanted && (
        <div role="status" className={styles.planText}>
          {load.status === "loading" && <p>{labels.loading}</p>}
          {load.status === "error" && <p>{labels.error}</p>}
          {load.status === "ready" && (
            <>
              <p>{span(first, first + count - 1)}</p>
              {count < nights && <p>{labels.short(count, nights, load.days.length)}</p>}
              {replaced.length > 0 && <p>{replaces(replaced)}</p>}
            </>
          )}
        </div>
      )}
      {wanted && load.status === "error" && <button type="button" className={styles.suggested} onClick={() => { onAnswer(); retry(); }}>{text[language].trips.retry}</button>}
    </div>
  );
}
