// Puts a place into a day of a trip with one press, and never twice when an answer is lost. No runtime imports: node's
// test runner loads this file as it is. Expenses have the same care in budget.ts.
import type { TripDetails } from "./api";
import type { TripProblem } from "./trips";

type Answer = { ok: true; data: TripDetails } | { ok: false; problem: TripProblem };

type AddApi = {
  read(tripId: string): Promise<Answer>;
  send(tripId: string, dayNumber: number, placeId: string): Promise<Answer>;
};

/** `unsure`: there was no answer, and the trip could not be read either. */
export type AddPlaceProblem = TripProblem | { kind: "unsure" };
export type AddPlaceAnswer = { ok: true; trip: TripDetails; itemId: string | null } | { ok: false; problem: AddPlaceProblem };

const itemsOf = (trip: TripDetails, dayNumber: number) => trip.days.find((day) => day.dayNumber === dayNumber)?.items ?? [];

/** The item with this place that was not in the day before. */
const newItem = (trip: TripDetails, dayNumber: number, placeId: string, before: ReadonlySet<string>) =>
  itemsOf(trip, dayNumber).findLast(({ id, place }) => place?.id === placeId && !before.has(id))?.id ?? null;

/** One adder serves one page or one form: it remembers what was sent but never answered. */
export function createPlaceAdder({ read, send }: AddApi) {
  /** The items the day had when the unanswered request left, by what was asked. */
  const unanswered = new Map<string, ReadonlySet<string>>();

  /** `trip` is the trip as the traveller sees it. */
  return async function add(trip: TripDetails, dayNumber: number, placeId: string): Promise<AddPlaceAnswer> {
    const asked = [trip.id, dayNumber, placeId].join(" ");

    /** Whether an earlier request did arrive; null when it did not. */
    async function arrived(before: ReadonlySet<string>): Promise<AddPlaceAnswer | null> {
      const current = await read(trip.id);
      if (!current.ok) return { ok: false, problem: current.problem.kind === "unknown" ? { kind: "unsure" } : current.problem };
      unanswered.delete(asked);
      const itemId = newItem(current.data, dayNumber, placeId, before);
      return itemId === null ? null : { ok: true, trip: current.data, itemId };
    }

    const earlier = unanswered.get(asked);
    const found = earlier && (await arrived(earlier));
    if (found) return found;

    const before = new Set(itemsOf(trip, dayNumber).map(({ id }) => id));
    const answer = await send(trip.id, dayNumber, placeId);
    if (answer.ok) return { ok: true, trip: answer.data, itemId: newItem(answer.data, dayNumber, placeId, before) };
    if (answer.problem.kind !== "unknown") return answer;
    unanswered.set(asked, before);
    return (await arrived(before)) ?? answer;
  };
}
