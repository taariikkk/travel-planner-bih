import { useReducedMotion } from "motion/react";
import { useState } from "react";
import type { SavedPlace, TripDetails } from "../lib/api";
import type { Suggestion } from "../lib/itinerary";
import type { Overview } from "../lib/overview-store";
import type { AddPlaceProblem } from "../lib/place-adder";
import { placeAdder, removeSavedPlace, savePlace } from "../trips/trip-api";
import type { Said, Trouble } from "./dashboard-notices";
import { DAY_PANEL } from "./day-scene";
import { flyStone, showBridge } from "./keystone-flight";

/** How the page tells what happened. */
export type Report = { clear(): void; say(said: Said): void; fail(trouble: Trouble): void; expire(): void };

export const savedName = ({ place, destination }: SavedPlace) => place?.name ?? destination?.name ?? "";

function troubleOf(kind: AddPlaceProblem["kind"]): Trouble {
  switch (kind) {
    case "unsure": return "unsure";
    case "unknown": return "change";
    case "item-limit": return "dayFull";
    case "place-not-found": return "placeGone";
    default: return "stale";
  }
}

const isFree = (trip: TripDetails | null, dayNumber: number) => trip?.days[dayNumber - 1]?.items.length === 0;

/** What can be done with a saved place: it goes into the plan, off the list and back on it. */
export function useSavedChanges(token: string, store: Overview, report: Report) {
  const still = useReducedMotion() ?? false;
  const [add] = useState(() => placeAdder(token));
  const [adding, setAdding] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<readonly string[]>([]);

  /** Shows a day that has just got its first item: the bridge comes on the screen, and the place becomes the keystone. */
  async function build(trip: TripDetails, dayNumber: number, from: Element | null) {
    const isOpen = () => {
      const now = store.getSnapshot();
      return now.trip?.id === trip.id && now.opening === null && now.dayNumber === dayNumber && isFree(now.trip, dayNumber);
    };
    if (!still && isOpen()) {
      await showBridge(dayNumber);
      if (isOpen()) await flyStone(dayNumber, from);
    }
    store.apply(trip);
  }

  function sayAdded(trip: TripDetails, dayNumber: number, itemId: string | null, name: string) {
    const title = store.getSnapshot().trip?.id === trip.id ? undefined : trip.title;
    report.say({ text: (labels) => labels.said.placeAdded(name, dayNumber, title), undo: itemId ? { kind: "item", tripId: trip.id, itemId, name } : undefined });
  }

  /** Puts a suggestion into the chosen day. `from` is the button that was pressed. */
  async function addIdea({ savedId, place }: Suggestion, from: Element) {
    const { trip, dayNumber } = store.getSnapshot();
    if (!trip || adding !== null) return;
    report.clear();
    setAdding(savedId);
    const answer = await add(trip, dayNumber, place.id);
    if (answer.ok) await build(answer.trip, dayNumber, from);
    setAdding(null);
    if (answer.ok) {
      sayAdded(answer.trip, dayNumber, answer.itemId, place.name);
      // The button that had the focus is gone with the free day.
      window.requestAnimationFrame(() => {
        if (document.activeElement === document.body) document.getElementById(DAY_PANEL)?.focus({ preventScroll: true });
      });
    } else if (answer.problem.kind === "session") report.expire();
    else {
      report.fail(troubleOf(answer.problem.kind));
      store.refresh();
    }
  }

  /** The dialog has put a place into a day of any trip. */
  async function placed(trip: TripDetails, dayNumber: number, itemId: string | null, name: string) {
    const { trip: open, opening } = store.getSnapshot();
    if (open?.id === trip.id && opening === null && isFree(open, dayNumber)) store.chooseDay(dayNumber);
    await build(trip, dayNumber, null);
    sayAdded(trip, dayNumber, itemId, name);
  }

  async function remove(saved: SavedPlace) {
    if (leaving.includes(saved.id)) return;
    report.clear();
    setLeaving((current) => [...current, saved.id]);
    const result = await removeSavedPlace(token, saved.id);
    setLeaving((current) => current.filter((id) => id !== saved.id));
    if (result.ok) {
      store.applySaved((list) => list.filter(({ id }) => id !== saved.id));
      report.say({ text: (labels) => labels.said.unsaved(savedName(saved)), undo: { kind: "saved", saved } });
    } else if (result.problem.kind === "session") report.expire();
    else report.fail("unsave");
  }

  /** The list is ordered by the time of saving, so what comes back is the newest. Resolves to whether it did. */
  async function restore(saved: SavedPlace): Promise<boolean> {
    const result = await savePlace(token, saved);
    if (result.ok) {
      const { id, createdAt } = result.data;
      store.applySaved((list) => [{ ...saved, id, createdAt }, ...list.filter((one) => one.id !== id)]);
      report.say({ text: (labels) => labels.said.savedAgain(savedName(saved)) });
    } else if (result.problem.kind === "session") report.expire();
    else report.fail("saveAgain");
    return result.ok || result.problem.kind !== "unknown";
  }

  return { adding, leaving, addIdea, placed, remove, restore };
}
