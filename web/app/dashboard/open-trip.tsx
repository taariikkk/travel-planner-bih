"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DayBridge } from "../components/trips/day-bridge";
import { useLanguage } from "../components/language-provider";
import type { SavedPlace } from "../lib/api";
import { planState } from "../lib/budget";
import { bridgeDays, readings, travellerOf, type TripTiming, tripTiming } from "../lib/dashboard";
import { text } from "../lib/i18n";
import { type Suggestion, suggestionsFor } from "../lib/itinerary";
import { useSarajevoMinutes } from "../trips/[id]/use-sarajevo-now";
import styles from "./dashboard.module.css";
import { DAY_PANEL, DayScene } from "./day-scene";
import type { TripAction } from "./trip-dialogs";
import { TripReadings } from "./trip-readings";
import { TripScene } from "./trip-scene";
import { type OpenTrip as Shown, useTripTurn } from "./use-trip-turn";

/** The first bridge of a visit rises; when the traveller comes back to the page it already stands. */
let hasRisen = false;

type Props = {
  open: Shown;
  /** Another trip is on its way. */
  opening: boolean;
  today: string;
  saved: readonly SavedPlace[];
  /** The saving whose place is on its way into the plan. */
  adding: string | null;
  onChooseDay(dayNumber: number): void;
  onAct(action: TripAction): void;
  onAdd(suggestion: Suggestion, from: HTMLElement): void;
};

/** One trip: its bridge, the sky of the chosen day and what is still missing. */
export function OpenTrip({ open, opening, today, saved, adding, onChooseDay, onAct, onAdd }: Props) {
  const labels = text[useLanguage()].dashboard;
  const still = useReducedMotion() ?? false;
  const titleId = useId();
  const day = useRef<HTMLDivElement>(null);
  const { trip, dayNumber, money, leaving } = useTripTurn(open, opening);
  const timing = tripTiming(trip, today);
  const plan = planState(money.plannedKm, money.totalKm);
  const missing = readings(trip, plan, today);

  function planDay(next: number) {
    onChooseDay(next);
    // The day has a new height and new words first.
    window.requestAnimationFrame(() => {
      day.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
      day.current?.focus({ preventScroll: true });
    });
  }

  return (
    <section aria-labelledby={titleId}>
      <TripScene
        trip={trip} timing={timing} ready={missing.ready} dayNumber={dayNumber} titleId={titleId} leaving={leaving} onSetDates={() => onAct({ kind: "dates", trip })}
        onShare={() => onAct({ kind: "share", trip })}
      >
        <TripBridge shown={{ trip, dayNumber, money }} today={today} timing={timing} sunk={leaving} label={labels.bridge.days} onSelect={onChooseDay} />
      </TripScene>
      <div className={styles.turning} data-leaving={leaving || undefined} inert={leaving}>
        <DayScene
          ref={day} trip={trip} today={today} dayNumber={dayNumber} suggestions={suggestionsFor(trip, dayNumber, saved)} adding={adding} onAdd={onAdd}
          onFindStay={(night) => onAct({ kind: "stay", trip, dayNumber: night })}
        />
        <TripReadings
          trip={trip} timing={timing} readings={missing} money={money} plan={plan} onPlanDay={planDay} onFindStay={(night) => onAct({ kind: "stay", trip, dayNumber: night })}
          onAddExpense={() => onAct({ kind: "expense", trip })} onSetPlan={() => onAct({ kind: "plan", trip })}
        />
      </div>
    </section>
  );
}

type BridgeProps = { shown: Shown; today: string; timing: TripTiming; sunk: boolean; label: string; onSelect(dayNumber: number): void };

/** Apart from the rest, because the light of the traveller moves every minute. */
function TripBridge({ shown: { trip, dayNumber, money }, today, timing, sunk, label, onSelect }: BridgeProps) {
  const minutes = useSarajevoMinutes();
  const [rises] = useState(() => !hasRisen);
  useEffect(() => { hasRisen = true; }, []);
  const days = useMemo(() => bridgeDays(trip, today), [today, trip]);
  return (
    <DayBridge
      days={days} selected={dayNumber} onSelect={onSelect} money={money} traveller={travellerOf(timing, minutes)}
      panelId={DAY_PANEL} label={label} tripKey={trip.id} rises={rises} sunk={sunk}
    />
  );
}
