"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useAuth } from "../components/auth-provider";
import {
  apiFetch, type Dashboard, type DayRoute, type ExpenseRequest, type SavedPlace, type ShareLink, type TripBudget, type TripBudgetSummary, type TripDetails, type TripRequest, type TripSummary,
} from "../lib/api";
import { getAuthModeHref } from "../lib/auth-return-to";
import { createExpenseAdder } from "../lib/budget";
import { type ItineraryChange, itineraryRequest } from "../lib/itinerary-sync";
import { createPlaceAdder } from "../lib/place-adder";
import { tripProblem, type TripProblem } from "../lib/trips";

export type TripResult<T> = { ok: true; data: T } | { ok: false; problem: TripProblem };

const tripPath = (id: string) => `/api/trips/${encodeURIComponent(id)}`;
const readJson = <T,>(response: Response) => response.json() as Promise<T>;

/** Every failure becomes a `TripProblem`, except an abort: only the caller that aborted knows to ignore it. */
async function send<T>(path: string, init: RequestInit, token: string, read: (response: Response) => Promise<T>): Promise<TripResult<T>> {
  try {
    const response = await apiFetch(path, init, token);
    if (!response.ok) return { ok: false, problem: tripProblem(response.status, await response.json().catch(() => null)) };
    return { ok: true, data: await read(response) };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return { ok: false, problem: { kind: "unknown" } };
  }
}

export function listTrips(token: string, signal?: AbortSignal): Promise<TripResult<TripSummary[]>> {
  return send("/api/trips", { signal }, token, readJson<TripSummary[]>);
}

export function getTrip(token: string, id: string, signal?: AbortSignal): Promise<TripResult<TripDetails>> {
  return send(tripPath(id), { signal }, token, readJson<TripDetails>);
}

export function createTrip(token: string, request: TripRequest): Promise<TripResult<TripDetails>> {
  return send("/api/trips", { method: "POST", body: JSON.stringify(request) }, token, readJson<TripDetails>);
}

export function updateTrip(token: string, id: string, request: TripRequest): Promise<TripResult<TripDetails>> {
  return send(tripPath(id), { method: "PUT", body: JSON.stringify(request) }, token, readJson<TripDetails>);
}

export function deleteTrip(token: string, id: string): Promise<TripResult<null>> {
  return send(tripPath(id), { method: "DELETE" }, token, async () => null);
}

export function addTripDestination(token: string, id: string, destinationId: string): Promise<TripResult<TripDetails>> {
  return send(`${tripPath(id)}/destinations`, { method: "POST", body: JSON.stringify({ destinationId }) }, token, readJson<TripDetails>);
}

/** Puts a place at the end of a day, from a page that does not show the plan. One press is one item, also when an answer is lost. */
export function placeAdder(token: string) {
  return createPlaceAdder({
    read: (id) => getTrip(token, id),
    send: (id, dayNumber, placeId) => send(`${tripPath(id)}/days/${dayNumber}/items`, { method: "POST", body: JSON.stringify({ placeId }) }, token, readJson<TripDetails>),
  });
}

/** One change to the day-by-day plan. Every one of them answers with the whole trip. */
export function changeItinerary(token: string, id: string, change: ItineraryChange): Promise<TripResult<TripDetails>> {
  const { method, path, body } = itineraryRequest(change);
  return send(`${tripPath(id)}${path}`, { method, body: body && JSON.stringify(body) }, token, readJson<TripDetails>);
}

/** The ways between the places of one day. */
export function getDayRoute(token: string, id: string, dayNumber: number, signal?: AbortSignal): Promise<TripResult<DayRoute>> {
  return send(`${tripPath(id)}/days/${dayNumber}/route`, { signal }, token, readJson<DayRoute>);
}

/** The link a trip is shared by, or null while it has none. */
export function getShareLink(token: string, id: string, signal?: AbortSignal): Promise<TripResult<ShareLink | null>> {
  return send(`${tripPath(id)}/share`, { signal }, token, async (response) => (response.status === 204 ? null : readJson<ShareLink>(response)));
}

/** Makes the link, or answers with the one that is already there. */
export function createShareLink(token: string, id: string): Promise<TripResult<ShareLink>> {
  return send(`${tripPath(id)}/share`, { method: "PUT" }, token, readJson<ShareLink>);
}

/** Turns the link off for everybody who has it. The next one has another address. */
export function removeShareLink(token: string, id: string): Promise<TripResult<null>> {
  return send(`${tripPath(id)}/share`, { method: "DELETE" }, token, async () => null);
}

/** What the overview opens with, in one answer. */
export function getDashboard(token: string, signal?: AbortSignal): Promise<TripResult<Dashboard>> {
  return send("/api/dashboard", { signal }, token, readJson<Dashboard>);
}

/** The answer knows only the ids; what was saved is known to whoever asks. Saving twice is one saving. */
export function savePlace(token: string, { destinationId, placeId }: Pick<SavedPlace, "destinationId" | "placeId">): Promise<TripResult<Pick<SavedPlace, "id" | "createdAt">>> {
  return send("/api/saved-places", { method: "POST", body: JSON.stringify({ destinationId, placeId }) }, token, readJson<Pick<SavedPlace, "id" | "createdAt">>);
}

/** One that was already removed in another tab is gone as well. */
export async function removeSavedPlace(token: string, id: string): Promise<TripResult<null>> {
  const result = await send(`/api/saved-places/${encodeURIComponent(id)}`, { method: "DELETE" }, token, async () => null);
  return !result.ok && result.problem.kind === "not-found" ? { ok: true, data: null } : result;
}

/** Every trip with its plan and what was spent on it. */
export function listBudgets(token: string, signal?: AbortSignal): Promise<TripResult<TripBudgetSummary[]>> {
  return send("/api/budgets", { signal }, token, readJson<TripBudgetSummary[]>);
}

export function getBudget(token: string, id: string, signal?: AbortSignal): Promise<TripResult<TripBudget>> {
  return send(`${tripPath(id)}/budget`, { signal }, token, readJson<TripBudget>);
}

/** Null removes the plan. This and every change to an expense answer with the whole budget. */
export function setBudgetPlan(token: string, id: string, plannedKm: number | null): Promise<TripResult<TripBudget>> {
  return send(`${tripPath(id)}/budget`, { method: "PUT", body: JSON.stringify({ plannedKm }) }, token, readJson<TripBudget>);
}

export function addExpense(token: string, id: string, request: ExpenseRequest): Promise<TripResult<TripBudget>> {
  return send(`${tripPath(id)}/expenses`, { method: "POST", body: JSON.stringify(request) }, token, readJson<TripBudget>);
}

export function updateExpense(token: string, id: string, expenseId: string, request: ExpenseRequest): Promise<TripResult<TripBudget>> {
  return send(`${tripPath(id)}/expenses/${encodeURIComponent(expenseId)}`, { method: "PUT", body: JSON.stringify(request) }, token, readJson<TripBudget>);
}

export function removeExpense(token: string, id: string, expenseId: string): Promise<TripResult<TripBudget>> {
  return send(`${tripPath(id)}/expenses/${encodeURIComponent(expenseId)}`, { method: "DELETE" }, token, readJson<TripBudget>);
}

/** Adds one expense to a trip, and never twice when an answer is lost. Make one for each opening of a form. */
export function expenseAdder(token: string, id: string) {
  return createExpenseAdder({
    read: () => getBudget(token, id),
    send: (request) => addExpense(token, id, request),
    update: (expenseId, request) => updateExpense(token, id, expenseId, request),
  });
}

/** What to do with a `session` problem: sign out and come back to `returnTo` after login. */
export function useSessionExpiry(returnTo: string): () => void {
  const { signOut } = useAuth();
  const router = useRouter();
  return useCallback(() => {
    signOut();
    router.replace(getAuthModeHref("/login", returnTo));
  }, [returnTo, router, signOut]);
}
