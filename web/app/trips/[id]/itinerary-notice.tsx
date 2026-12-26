"use client";

import { AnimatePresence, motion } from "motion/react";
import { useLanguage } from "../../components/language-provider";
import { easeOutExpo } from "../../components/tok/motion-presets";
import { text } from "../../lib/i18n";
import { itemName } from "../../lib/itinerary";
import type { ItineraryUndo } from "../../lib/itinerary-sync";
import type { Night } from "../../lib/trip-nights";
import { ItineraryIcon } from "./itinerary-icon";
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

/**
 * What just happened to the plan, at the foot of the screen. It stays until the next change or until it is
 * closed: a message with a way back is easy to miss when it leaves by itself.
 */
export function ItineraryNotice({ undo, problem, onUndo, onDismissUndo, onDismissProblem }: Props) {
  const labels = text[useLanguage()].trips.itinerary.notice;
  const outcome = undo && outcomeOf(undo, labels);
  const slide = { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 12 }, transition: { duration: 0.4, ease: easeOutExpo } };

  return (
    <div className={styles.notices}>
      <div role="alert">
        <AnimatePresence>
          {problem && (
            <motion.div key="problem" className={styles.notice} data-problem="" {...slide}>
              <p>{problem}</p>
              <button type="button" className={styles.noticeClose} aria-label={labels.close} onClick={onDismissProblem}><ItineraryIcon name="close" size={16} /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div role="status">
        <AnimatePresence>
          {undo && (
            // One message, so a new one takes the place of the last without the two standing one above the other.
            <motion.div key="undo" className={styles.notice} {...slide}>
              <p>{outcome}</p>
              <button type="button" className={styles.noticeAction} onClick={() => onUndo(undo.id)}>{labels.undo}</button>
              <button type="button" className={styles.noticeClose} aria-label={labels.close} onClick={onDismissUndo}><ItineraryIcon name="close" size={16} /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
