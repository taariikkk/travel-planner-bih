"use client";

import { type ReactNode, useId } from "react";
import { useLanguage } from "../components/language-provider";
import { Tick } from "../components/tok/tick";
import type { TripDetails } from "../lib/api";
import type { PlanState } from "../lib/budget";
import type { Readings, TripTiming } from "../lib/dashboard";
import { formatAmount, formatKm, text } from "../lib/i18n";
import { Suns, Water, Windows } from "./readings-art";
import styles from "./trip-readings.module.css";

type Props = {
  trip: TripDetails;
  timing: TripTiming;
  readings: Readings;
  money: { plannedKm: number | null; totalKm: number };
  plan: PlanState;
  onPlanDay(dayNumber: number): void;
  onFindStay(dayNumber: number): void;
  onAddExpense(): void;
  onSetPlan(): void;
};

/** How far the trip has come, as three openings of a bridge: suns, windows and water. Each leads to what it still misses. */
export function TripReadings({ timing, readings: { days, nights, ready }, money: { plannedKm, totalKm }, plan, onPlanDay, onFindStay, onAddExpense, onSetPlan }: Props) {
  const language = useLanguage();
  const labels = text[language].dashboard.readings;
  const titleId = useId();
  const remaining = timing.kind === "current";
  const title = ready ? labels.title.ready : timing.kind === "upcoming" ? labels.title.before : labels.title.during;
  const count = (done: number, all: number) => labels.of(String(done), String(all));

  return (
    <section className={styles.readings} aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      <ul>
        <Reading
          layer="days" picture={<Suns filled={days.filled} />} figure={count(days.done, days.filled.length)} name={labels.days(days.filled.length, remaining)}
          action={days.next === null ? null : { label: labels.planDay(days.next), run: () => onPlanDay(days.next!) }} done={labels.daysDone}
        />
        {nights && (
          <Reading
            layer="nights" picture={<Windows filled={nights.filled} />} figure={count(nights.done, nights.filled.length)} name={labels.nights(nights.filled.length, remaining)}
            action={nights.next === null ? null : { label: labels.findStay(nights.next), opensDialog: true, run: () => onFindStay(nights.next!) }} done={labels.nightsDone}
          />
        )}
        <Reading
          layer="money" picture={<Water share={plannedKm === null ? null : totalKm / plannedKm} />}
          figure={plannedKm === null ? formatKm(totalKm, language) : labels.of(formatAmount(totalKm, language), formatKm(plannedKm, language))}
          name={plan.kind === "none" ? labels.spentNoPlan : plan.kind === "over" ? labels.spentOver(formatKm(plan.amountKm, language)) : labels.spent}
          action={plan.kind === "none" ? { label: labels.setPlan, opensDialog: true, run: onSetPlan } : { label: labels.addExpense, opensDialog: true, run: onAddExpense }}
        />
      </ul>
    </section>
  );
}

type ReadingProps = {
  layer: "days" | "nights" | "money";
  picture: ReactNode;
  figure: string;
  name: string;
  action: { label: string; opensDialog?: boolean; run(): void } | null;
  done?: string;
};

function Reading({ layer, picture, figure, name, action, done }: ReadingProps) {
  return (
    <li data-layer={layer}>
      <span className={styles.opening}>{picture}</span>
      <p className={styles.figure}><span key={figure}>{figure}</span></p>
      <p className={styles.name}>{name}</p>
      {/* The whole opening leads where these words lead. */}
      {action
        ? <button type="button" className={styles.action} aria-haspopup={action.opensDialog ? "dialog" : undefined} onClick={action.run}>{action.label}</button>
        : <p className={styles.done}><Tick size={19} />{done}</p>}
    </li>
  );
}
