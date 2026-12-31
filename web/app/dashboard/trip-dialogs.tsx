"use client";

import { useId, useRef, useState } from "react";
import { ExpenseForm } from "../components/budget/expense-form";
import { PlanForm } from "../components/budget/plan-form";
import { useLanguage } from "../components/language-provider";
import { ShareDialog } from "../components/trips/share-dialog";
import { TripDialog } from "../components/trips/trip-dialog";
import { TripEditDialog } from "../components/trips/trip-edit-dialog";
import { apiFetch, type Expense, type ExpenseCategory, type TripBudget, type TripDetails } from "../lib/api";
import { type AddAnswer, type ChangeProblem, todayIn } from "../lib/budget";
import { tripTiming } from "../lib/dashboard";
import { formatKm, text } from "../lib/i18n";
import type { Night } from "../lib/trip-nights";
import type { TripProblem } from "../lib/trips";
import { fetchStays, rememberStays } from "../trips/[id]/place-source";
import { StayPicker } from "../trips/[id]/stay-picker";
import { changeItinerary, expenseAdder, getBudget, removeExpense, setBudgetPlan } from "../trips/trip-api";
import type { Said } from "./dashboard-notices";

/** What is being changed. It keeps its trip, so another one on the screen never gets what was typed for this one. */
export type TripAction = { trip: TripDetails } & ({ kind: "expense" | "plan" | "dates" | "share" } | { kind: "stay"; dayNumber: number });

type Props = {
  action: TripAction;
  token: string;
  /** The date in Bosnia and Herzegovina. */
  today: string;
  /** The plan and what was spent, as the overview last saw them. */
  money: Pick<TripBudget, "plannedKm" | "totalKm">;
  onClose(): void;
  onBudget(budget: TripBudget, said: Said | null): void;
  onTrip(trip: TripDetails, said: Said): void;
  /** The trip is not what the form thinks it is. */
  onStale(): void;
  onSessionExpired(): void;
};

/** The forms of the trip page and of its budget, opened where something is missing. A failure leaves them open. */
export function TripDialogs(props: Props) {
  const { action, token, onClose, onTrip, onStale, onSessionExpired } = props;
  if (action.kind === "dates") {
    return <TripEditDialog trip={action.trip} token={token} open onClose={onClose} onSaved={(trip) => onTrip(trip, { text: (labels) => labels.said.saved })} onSessionExpired={onSessionExpired} />;
  }
  if (action.kind === "share") return <ShareDialog trip={action.trip} token={token} open onClose={onClose} onGone={onStale} onSessionExpired={onSessionExpired} />;
  if (action.kind === "stay") return <StayDialog {...props} trip={action.trip} dayNumber={action.dayNumber} />;
  return <MoneyDialog {...props} kind={action.kind} trip={action.trip} />;
}

function MoneyDialog({ kind, trip, token, today, money, onClose, onBudget, onStale, onSessionExpired }: Props & { kind: "expense" | "plan"; trip: TripDetails }) {
  const language = useLanguage();
  const titleId = useId();
  const { id } = trip;
  /** One for this opening of the form: it remembers an expense that was sent but never answered. */
  const [add] = useState(() => expenseAdder(token, id));
  /** An earlier try did add the expense, so from here on the form changes it. */
  const [added, setAdded] = useState<Expense>();
  const [category, setCategory] = useState<ExpenseCategory>("food");
  /** The dialog stays while a change is being saved, so its outcome is never lost. */
  const saving = useRef(false);
  const close = () => { if (!saving.current) onClose(); };

  async function change(send: () => Promise<AddAnswer>, said: Said): Promise<ChangeProblem | null> {
    saving.current = true;
    const result = await send();
    saving.current = false;
    if (result.ok) {
      onBudget(result.data, said);
      return null;
    }
    if (result.problem.kind === "session") onSessionExpired();
    // The trip got shorter elsewhere: the form needs its new days.
    if (result.problem.kind === "day-not-found") onStale();
    if (result.found) {
      onBudget(result.found.budget, null);
      setAdded(result.found.expense);
    }
    return result.problem;
  }

  /** One that was already deleted in another tab is gone as well. */
  async function remove(expense: Expense): Promise<AddAnswer> {
    const result = await removeExpense(token, id, expense.id);
    return !result.ok && result.problem.kind === "expense-not-found" ? getBudget(token, id) : result;
  }

  return (
    <TripDialog open onClose={close} labelledBy={titleId}>
      {kind === "plan" ? (
        <PlanForm
          budget={{ ...money, dayCount: trip.dayCount }} titleId={titleId} onCancel={close}
          save={(next) => change(() => setBudgetPlan(token, id, next), { text: ({ said }) => (next === null ? said.planRemoved : said.plan(formatKm(next, language))) })}
        />
      ) : (
        <ExpenseForm
          trip={{ startDate: trip.startDate, dayCount: trip.dayCount, today: todayIn(tripTiming(trip, today)) }}
          expense={added} category={category} onChooseCategory={setCategory} titleId={titleId} onCancel={close}
          save={(request) => change(() => add(request), { text: ({ said }) => said.expense(formatKm(request.amountKm, language)) })}
          remove={(expense) => change(() => remove(expense), {
            text: ({ said }) => said.expenseRemoved(formatKm(expense.amountKm, language)),
            undo: { kind: "expense", tripId: id, expense, add: expenseAdder(token, id) },
          })}
        />
      )}
    </TripDialog>
  );
}

const STAY_PROBLEMS: Partial<Record<TripProblem["kind"], "stayGone" | "stale">> = {
  "accommodation-not-found": "stayGone", "day-not-found": "stale", "stale-itinerary": "stale", "not-found": "stale",
};

function StayDialog({ trip, dayNumber, token, onClose, onTrip, onStale, onSessionExpired }: Props & { trip: TripDetails; dayNumber: number }) {
  const labels = text[useLanguage()].dashboard.problems;
  const titleId = useId();
  const [loadStays] = useState(() => rememberStays((destinationId) => fetchStays(destinationId, (path, init) => apiFetch(path, init))));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<"stayGone" | "stale" | "change" | null>(null);

  async function choose(nights: Night[]) {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    const result = await changeItinerary(token, trip.id, { kind: "nights", nights });
    setSaving(false);
    if (!result.ok) {
      if (result.problem.kind === "session") return onSessionExpired();
      const kind = STAY_PROBLEMS[result.problem.kind] ?? "change";
      if (kind === "stale") onStale();
      return setProblem(kind);
    }
    const chosen = nights.flatMap(({ accommodation }) => accommodation ?? []);
    const before = nights.map(({ dayNumber: night }) => ({ dayNumber: night, accommodation: trip.days[night - 1].accommodation }));
    onTrip(result.data, {
      text: ({ said }) => (chosen.length > 0 ? said.stay(chosen[0].name, chosen.length) : said.stayRemoved(nights.length)),
      undo: { kind: "nights", tripId: trip.id, nights: before },
    });
  }

  return (
    <TripDialog variant="panel" open onClose={() => { if (!saving) onClose(); }} labelledBy={titleId}>
      <StayPicker trip={trip} dayNumber={dayNumber} titleId={titleId} loadStays={loadStays} onChoose={(nights) => void choose(nights)} problem={problem && labels[problem]} saving={saving} />
    </TripDialog>
  );
}
