"use client";

import { useLanguage } from "../../components/language-provider";
import { Notices } from "../../components/trips/notices";
import { text } from "../../lib/i18n";
import { itemName } from "../../lib/itinerary";
import type { ItineraryUndo } from "../../lib/itinerary-sync";
import type { Night } from "../../lib/trip-nights";
import styles from "./itinerary.module.css";

type Labels = (typeof text)["bs" | "en"]["trips"]["itinerary"]["notice"];

/** The rest of a stay that got shorter is left out: what was chosen is said first, and the days show the rest. */
function nightsOutcome(nights: readonly Night[], labels: Labels): string {
  const chosen = nights.flatMap(({ accommodation }) => accommodation ?? []);
  return chosen.length > 0 ? labels.nightsSet(chosen[0].name, chosen.length) : labels.nightsCleared(nights.length);
}

function outcomeOf(undo: ItineraryUndo, labels: Labels): string {
  if (undo.kind === "order") return labels.reordered(undo.dayNumber);
  if (undo.kind === "nights") return nightsOutcome(undo.nights, labels);
  const name = itemName(undo.item);
  if (undo.kind === "remove") return labels.removed(name);
  return undo.dayNumber === undo.fromDay ? labels.movedTo(name, undo.position + 1) : labels.movedToDay(name, undo.dayNumber);
}

type Props = {
  undo: ItineraryUndo | null;
  problem: string | null;
  onUndo(id: number): void;
  onDismissUndo(): void;
  onDismissProblem(): void;
};

/** What just happened to the plan, with a way back. */
export function ItineraryNotice({ undo, problem, onUndo, onDismissUndo, onDismissProblem }: Props) {
  const labels = text[useLanguage()].trips.itinerary.notice;
  return (
    <Notices
      className={styles.notices} closeLabel={labels.close} problem={problem} onDismissProblem={onDismissProblem} onDismissOutcome={onDismissUndo}
      outcome={undo && { text: outcomeOf(undo, labels), action: { label: labels.undo, run: () => onUndo(undo.id) } }}
    />
  );
}
