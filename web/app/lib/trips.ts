import type { DestinationSearchItem, TripDetails, TripRequest, TripSummary } from "./api";
import type { DateChoice } from "./calendar";

/** Mirrors the limits of `Trip` and `TripService` in the API, which stay the final check. */
export const TRIP_LIMITS = {
  titleLength: 100,
  days: 30,
  travelers: 20,
  destinations: 10,
  minStartDate: "2000-01-01",
  startYearsAhead: 5,
} as const;

export type TripStatus = "current" | "upcoming" | "undated" | "past";

/** Why a trip request failed. The API's own messages are English, so the UI words each kind itself. */
export type TripProblem =
  | { kind: "planned-days"; itemCount: number }
  | { kind: "trip-limit" | "destination-limit" | "not-found" | "destination-not-found" | "invalid" | "session" | "unknown" }
  | { kind: ItineraryProblemKind }
  | { kind: "expense-limit" | "expense-not-found" };

/** `stale-itinerary` and a missing day or item mean the trip changed elsewhere, so it is loaded again. */
type ItineraryProblemKind = "item-limit" | "stale-itinerary" | "day-not-found" | "item-not-found" | "place-not-found" | "accommodation-not-found";

const DAY_MS = 86_400_000;
const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** Days since the epoch for a "YYYY-MM-DD" date; UTC, so daylight saving never shortens a day. */
function dayNumberOf(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/** The user's own calendar date: a trip that ends today is under way until local midnight. */
export function localToday(now: Date): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date: string, days: number): string {
  return new Date((dayNumberOf(date) + days) * DAY_MS).toISOString().slice(0, 10);
}

export function endDateFor(startDate: string, dayCount: number): string {
  return addDays(startDate, dayCount - 1);
}

/** Days from start to end, both included. */
export function dayCountBetween(startDate: string, endDate: string): number {
  return dayNumberOf(endDate) - dayNumberOf(startDate) + 1;
}

/** The latest start the API accepts. February 29 becomes 28 in a common year, like .NET's AddYears. */
export function maxStartDate(today: string): string {
  const [year, month, day] = today.split("-").map(Number);
  const target = year + TRIP_LIMITS.startYearsAhead;
  const lastDay = new Date(Date.UTC(target, month, 0)).getUTCDate();
  return `${pad(target, 4)}-${pad(month)}-${pad(Math.min(day, lastDay))}`;
}

// "YYYY-MM-DD" strings sort like the dates they stand for, so plain comparison is enough below.
export function tripStatus(trip: Pick<TripSummary, "startDate" | "endDate">, today: string): TripStatus {
  if (!trip.startDate || !trip.endDate) return "undated";
  if (trip.endDate < today) return "past";
  return trip.startDate > today ? "upcoming" : "current";
}

const STATUS_ORDER: readonly TripStatus[] = ["current", "upcoming", "undated", "past"];
const compareText = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);
/** What a trip is grouped and sorted by; its budget in the overview has the same. */
type GroupedTrip = Pick<TripSummary, "startDate" | "endDate" | "updatedAt">;
const byStart = (left: GroupedTrip, right: GroupedTrip) => compareText(left.startDate ?? "", right.startDate ?? "");
const compareInGroup: Record<TripStatus, (left: GroupedTrip, right: GroupedTrip) => number> = {
  current: byStart,
  upcoming: byStart,
  undated: (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
  past: (left, right) => compareText(right.endDate ?? "", left.endDate ?? ""),
};

export type TripGroup<T> = { status: TripStatus; trips: T[] };

/** Non-empty groups in the order a traveller needs them; the nearest trip leads each one. */
export function groupTrips<T extends GroupedTrip>(trips: readonly T[], today: string): TripGroup<T>[] {
  return STATUS_ORDER
    .map((status) => ({
      status,
      trips: trips.filter((trip) => tripStatus(trip, today) === status).sort(compareInGroup[status]),
    }))
    .filter((group) => group.trips.length > 0);
}

/** Itinerary items on the days a shorter trip would drop. */
export function plannedItemsBeyond(trip: Pick<TripDetails, "days">, dayCount: number): number {
  return trip.days.reduce((count, day) => (day.dayNumber > dayCount ? count + day.items.length : count), 0);
}

const NOT_FOUND_CODES = ["destination-not-found", "day-not-found", "item-not-found", "place-not-found", "accommodation-not-found", "expense-not-found"] as const;
const CONFLICT_CODES = ["trip-limit", "destination-limit", "item-limit", "stale-itinerary", "expense-limit"] as const;

export function tripProblem(status: number, body: unknown): TripProblem {
  if (status === 401 || status === 403) return { kind: "session" };
  if (status === 400) return { kind: "invalid" };
  const { code, itemCount } = (typeof body === "object" && body !== null ? body : {}) as { code?: unknown; itemCount?: unknown };
  if (status === 404) return { kind: NOT_FOUND_CODES.find((known) => known === code) ?? "not-found" };
  if (status !== 409) return { kind: "unknown" };
  const conflict = CONFLICT_CODES.find((known) => known === code);
  if (conflict) return { kind: conflict };
  if (code === "planned-days" && typeof itemCount === "number" && Number.isInteger(itemCount) && itemCount > 0) {
    return { kind: "planned-days", itemCount };
  }
  return { kind: "unknown" };
}

/* ---------- The trip form: shared by create, edit and later "add to plan" and the dashboard ---------- */

export type TripDestinationChoice = { id: string; slug: string; name: string };

/** Both the dates and the day count are kept, so switching between them loses nothing already entered. */
export type TripFormState = {
  title: string;
  knowsDates: boolean;
  startDate: string;
  endDate: string;
  dayCount: number;
  travelers: number;
  destinations: TripDestinationChoice[];
};

export type TripFormErrors = {
  title?: "required" | "tooLong";
  dates?: "missing" | "order" | "range" | "tooLong";
};

const SEARCH_MIN_LENGTH = 2;
const SEARCH_CHOICES = 5;

const toChoice = ({ id, slug, name }: TripDestinationChoice): TripDestinationChoice => ({ id, slug, name });

export function emptyTripForm(): TripFormState {
  return { title: "", knowsDates: false, startDate: "", endDate: "", dayCount: 3, travelers: 2, destinations: [] };
}

export function formFromTrip(trip: TripDetails): TripFormState {
  return {
    title: trip.title,
    knowsDates: trip.startDate !== null,
    startDate: trip.startDate ?? "",
    endDate: trip.endDate ?? "",
    dayCount: trip.dayCount,
    travelers: trip.travelers,
    destinations: trip.destinations.map(toChoice),
  };
}

/** The day count carries over to the other mode, unless the dates are incomplete or out of bounds. */
export function setKnowsDates(state: TripFormState, knowsDates: boolean): TripFormState {
  if (knowsDates) {
    return { ...state, knowsDates, endDate: state.startDate ? endDateFor(state.startDate, state.dayCount) : "" };
  }
  const days = state.startDate && state.endDate ? dayCountBetween(state.startDate, state.endDate) : 0;
  return { ...state, knowsDates, dayCount: days >= 1 && days <= TRIP_LIMITS.days ? days : state.dayCount };
}

function dateError({ startDate, endDate }: TripFormState, today: string): TripFormErrors["dates"] {
  if (!startDate || !endDate) return "missing";
  if (endDate < startDate) return "order";
  if (startDate < TRIP_LIMITS.minStartDate || startDate > maxStartDate(today)) return "range";
  return dayCountBetween(startDate, endDate) > TRIP_LIMITS.days ? "tooLong" : undefined;
}

export function validateTripForm(state: TripFormState, today: string): TripFormErrors {
  const errors: TripFormErrors = {};
  const title = state.title.trim();
  if (!title) errors.title = "required";
  else if (title.length > TRIP_LIMITS.titleLength) errors.title = "tooLong";
  const dates = state.knowsDates ? dateError(state, today) : undefined;
  if (dates) errors.dates = dates;
  return errors;
}

/** Expects a form that passed `validateTripForm`. */
export function tripRequestFromForm(state: TripFormState, removePlannedDays: boolean): TripRequest {
  return {
    title: state.title.trim(),
    startDate: state.knowsDates ? state.startDate : null,
    dayCount: state.knowsDates ? dayCountBetween(state.startDate, state.endDate) : state.dayCount,
    travelers: state.travelers,
    destinationIds: state.destinations.map((destination) => destination.id),
    removePlannedDays,
  };
}

export function addDestinationChoice(list: readonly TripDestinationChoice[], choice: TripDestinationChoice): TripDestinationChoice[] {
  if (list.length >= TRIP_LIMITS.destinations || list.some((item) => item.id === choice.id)) return [...list];
  return [...list, toChoice(choice)];
}

export function moveDestinationChoice(list: readonly TripDestinationChoice[], index: number, offset: -1 | 1): TripDestinationChoice[] {
  const next = [...list];
  const target = index + offset;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function searchQueryReady(query: string): boolean {
  return query.trim().length >= SEARCH_MIN_LENGTH;
}

/** The first few results that are not on the trip yet. */
export function searchChoices(items: readonly DestinationSearchItem[], chosen: readonly TripDestinationChoice[]): TripDestinationChoice[] {
  const taken = new Set(chosen.map((item) => item.id));
  return items.filter((item) => !taken.has(item.id)).slice(0, SEARCH_CHOICES).map(toChoice);
}

/** True when the search found something, but all of it is on the trip already. */
export function onlyChosenFound(items: readonly DestinationSearchItem[], chosen: readonly TripDestinationChoice[]): boolean {
  return items.length > 0 && searchChoices(items, chosen).length === 0;
}

/** The stop that takes the focus once `list[index]` is removed: the next one, else the new last one, else none. */
export function focusAfterRemoval(list: readonly TripDestinationChoice[], index: number): string | null {
  return (list[index + 1] ?? list[index - 1])?.id ?? null;
}

/** The days a shorter trip drops and the itinerary items lost with them. */
export type RemovedDays = { first: number; last: number; itemCount: number };

/** Null when a trip of `dayCount` days loses no itinerary item. */
export function removedDays(trip: Pick<TripDetails, "dayCount" | "days">, dayCount: number): RemovedDays | null {
  const itemCount = plannedItemsBeyond(trip, dayCount);
  return itemCount > 0 ? { first: dayCount + 1, last: trip.dayCount, itemCount } : null;
}

/** Why the form stays open: a failure, or planned days to confirm before they are deleted. */
export type TripFormProblem = TripProblem | { kind: "removed-days"; days: RemovedDays };

type TripEditApi = {
  save(request: TripRequest): Promise<TripProblem | null>;
  reload(): Promise<{ ok: true; data: TripDetails } | { ok: false; problem: TripProblem }>;
};

/**
 * Saves an edited trip and never deletes planned days the traveller has not `confirmed`. The trip may have
 * changed in another tab since the page loaded it, so the days are always read from the server: when it
 * refuses to drop them, and again right before a confirmed deletion.
 */
export async function saveTripEdit(request: TripRequest, confirmed: RemovedDays | null, api: TripEditApi): Promise<TripFormProblem | null> {
  let removePlannedDays = false;
  if (confirmed) {
    const current = await api.reload();
    if (!current.ok) return current.problem;
    const days = removedDays(current.data, request.dayCount);
    if (days && (days.last !== confirmed.last || days.itemCount !== confirmed.itemCount)) return { kind: "removed-days", days };
    removePlannedDays = days !== null;
  }
  const problem = await api.save({ ...request, removePlannedDays });
  if (problem?.kind !== "planned-days") return problem;
  const current = await api.reload();
  if (!current.ok) return current.problem;
  const days = removedDays(current.data, request.dayCount);
  return days ? { kind: "removed-days", days } : { kind: "unknown" };
}

/* ---------- "Add to plan" on a destination page ---------- */

export type PlannableDestination = TripDestinationChoice & { suggestedStayMinDays: number; suggestedStayRecommendedDays?: number | null };

/** A new trip that starts from one destination: its name, its recommended stay and the destination itself. */
export function draftFromDestination(destination: PlannableDestination): TripFormState {
  const stay = destination.suggestedStayRecommendedDays ?? destination.suggestedStayMinDays;
  return {
    ...emptyTripForm(),
    title: destination.name.slice(0, TRIP_LIMITS.titleLength),
    dayCount: Math.min(Math.max(stay, 1), TRIP_LIMITS.days),
    destinations: [toChoice(destination)],
  };
}

/** A new trip for what was typed into the search. A departure without a return is a trip of one day. */
export function draftFromSearch(destination: TripDestinationChoice, when: DateChoice): TripFormState {
  const draft = { ...emptyTripForm(), title: destination.name.slice(0, TRIP_LIMITS.titleLength), destinations: [toChoice(destination)] };
  if (when === null) return draft;
  if (!("start" in when)) return { ...draft, dayCount: when.dayCount };
  const endDate = when.end ?? when.start;
  return { ...draft, knowsDates: true, startDate: when.start, endDate, dayCount: dayCountBetween(when.start, endDate) };
}

export function holdsDestination(trip: Pick<TripSummary, "destinations">, destinationId: string): boolean {
  return trip.destinations.some((destination) => destination.id === destinationId);
}

/** The trips that are not over, in the order of the trips page. */
export function tripsAhead<T extends GroupedTrip>(trips: readonly T[], today: string): T[] {
  return groupTrips(trips, today).filter((group) => group.status !== "past").flatMap((group) => group.trips);
}

export type TripChoice = { trip: TripSummary; state: "available" | "added" | "full" };

/** The trips ahead, and whether the destination can still go to them. */
export function tripChoices(trips: readonly TripSummary[], destinationId: string, today: string): TripChoice[] {
  return tripsAhead(trips, today).map((trip) => {
    const added = holdsDestination(trip, destinationId);
    return { trip, state: added ? "added" : trip.destinations.length >= TRIP_LIMITS.destinations ? "full" : "available" };
  });
}
