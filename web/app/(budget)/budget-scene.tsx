"use client";

import { useParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "../components/auth-provider";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { useMedia } from "../dashboard/use-media";
import { WIDE_QUERY } from "../lib/budget-scene";
import { type BudgetApi, createBudgetBook } from "../lib/budget-store";
import { text } from "../lib/i18n";
import { groupTrips } from "../lib/trips";
import { MissingTrip, TripState } from "../trips/[id]/trip-state";
import { useSarajevoToday } from "../trips/[id]/use-sarajevo-now";
import { expenseAdder, getBudget, listBudgets, removeExpense, setBudgetPlan, updateExpense, useSessionExpiry } from "../trips/trip-api";
import { LoadingBudget, NoTrips } from "./all-budgets";
import { BudgetPage } from "./budget-page";

/** The budget of the trip in the address, or all of them. */
export function BudgetScene() {
  const { id = null } = useParams<{ id?: string }>();
  const { token } = useAuth();
  return token ? <Budgets key={token} token={token} tripId={id} /> : <LoadingBudget opened={id !== null} />;
}

const budgetApi = (token: string, id: string): BudgetApi => ({
  read: () => getBudget(token, id),
  adder: () => expenseAdder(token, id),
  update: (expenseId, request) => updateExpense(token, id, expenseId, request),
  remove: (expenseId) => removeExpense(token, id, expenseId),
  setPlan: (plannedKm) => setBudgetPlan(token, id, plannedKm),
});

function Budgets({ token, tripId }: { token: string; tripId: string | null }) {
  const labels = text[useLanguage()].budget;
  const wide = useMedia(WIDE_QUERY);
  const today = useSarajevoToday();
  const expireSession = useSessionExpiry(tripId === null ? "/budget" : `/trips/${tripId}/budget`);
  const [book] = useState(() => createBudgetBook({ list: () => listBudgets(token), trip: (id) => budgetApi(token, id) }));
  const { rows, problem, told } = useSyncExternalStore(book.subscribe, book.getSnapshot, book.getSnapshot);
  const [retrying, setRetrying] = useState(false);
  /** The trip that the mouse was on last. One whose page was open is still the chosen one afterwards. */
  const [pointed, setPointed] = useState(tripId);
  if (tripId !== null && tripId !== pointed) setPointed(tripId);

  useEffect(() => {
    void book.open(tripId);
  }, [book, tripId]);
  const onSessionExpired = useEffectEvent(expireSession);
  useEffect(() => {
    if (problem?.kind === "session") onSessionExpired();
  }, [problem]);

  const trips = useMemo(() => rows && groupTrips(rows, today).flatMap((group) => group.trips), [rows, today]);
  // Nothing is pointed at on a phone, so there the first trip stays on top.
  const chosen = tripId ?? (wide && trips?.some((trip) => trip.tripId === pointed) ? pointed : trips?.[0]?.tripId ?? null);
  const store = chosen === null ? null : book.store(chosen);

  if (tripId === null && trips?.length === 0) return <NoTrips />;
  // Also when its budget was shown until now. The page goes, and its drawings with it.
  if (tripId !== null && problem?.kind === "not-found") return <MissingTrip />;
  if (store && (tripId !== null || trips)) {
    const known = trips?.some((trip) => trip.tripId === chosen) ? trips : [store.getSnapshot().budget];
    const teller = (told !== null && book.store(told)) || store;
    return <BudgetPage store={store} teller={teller} trips={known} opened={tripId !== null} today={today} onPoint={setPointed} onSessionExpired={expireSession} />;
  }
  if (problem && problem.kind !== "session") {
    return (
      <TripState title={labels.loadError}>
        <MagneticButton variant="ghost" pending={retrying} onClick={() => { setRetrying(true); void book.open(tripId).finally(() => setRetrying(false)); }}>{labels.retry}</MagneticButton>
      </TripState>
    );
  }
  return <LoadingBudget opened={tripId !== null} />;
}
