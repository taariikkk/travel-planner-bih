"use client";

import { useLanguage } from "../components/language-provider";
import { Notices } from "../components/trips/notices";
import type { Expense, SavedPlace } from "../lib/api";
import type { Adder } from "../lib/budget-store";
import { text } from "../lib/i18n";
import type { OverviewEvent } from "../lib/overview-store";
import type { Night } from "../lib/trip-nights";
import styles from "./dashboard.module.css";

type Labels = (typeof text)["bs" | "en"]["dashboard"];

/** What a change can be taken back to. */
export type Undo =
  | { kind: "nights"; tripId: string; nights: readonly Night[] }
  | { kind: "item"; tripId: string; itemId: string; name: string }
  | { kind: "expense"; tripId: string; expense: Expense; add: Adder }
  | { kind: "saved"; saved: SavedPlace };

/** What a change did, in whichever language the page is when it is read. */
export type Said = { text(labels: Labels): string; undo?: Undo };
export type Trouble = keyof Labels["problems"];

const EVENTS = { gone: "lastTripGone", "gone-next": "tripGone", "trip-error": "tripError" } as const;

type Props = {
  said: Said | null;
  trouble: Trouble | null;
  event: OverviewEvent | null;
  onUndo(undo: Undo): void;
  onDismissSaid(): void;
  onDismissTrouble(): void;
};

/** One message about the last change, and one about what went wrong. */
export function DashboardNotices({ said, trouble, event, onUndo, onDismissSaid, onDismissTrouble }: Props) {
  const labels = text[useLanguage()].dashboard;
  const undo = said?.undo;
  return (
    <Notices
      className={styles.notices} closeLabel={labels.said.close} onDismissProblem={onDismissTrouble} onDismissOutcome={onDismissSaid}
      problem={trouble ? labels.problems[trouble] : event && labels[EVENTS[event.kind]]}
      outcome={said && { text: said.text(labels), action: undo && { label: labels.said.undo, run: () => onUndo(undo) } }}
    />
  );
}
