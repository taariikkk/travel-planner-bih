"use client";

import { AnimatePresence, motion } from "motion/react";
import { ItineraryIcon } from "../../trips/[id]/itinerary-icon";
import { easeOutExpo } from "../tok/motion-presets";
import styles from "./notices.module.css";

type Props = {
  problem: string | null;
  /** What just happened, and the way back when there is one. */
  outcome: { text: string; action?: { label: string; run(): void } } | null;
  closeLabel: string;
  onDismissProblem(): void;
  onDismissOutcome(): void;
  className?: string;
};

/**
 * What just happened, or did not, at the foot of the screen. It stays until the next change or until it is closed: a
 * message with a way back is easy to miss when it leaves by itself.
 */
export function Notices({ problem, outcome, closeLabel, onDismissProblem, onDismissOutcome, className }: Props) {
  const slide = { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 12 }, transition: { duration: 0.4, ease: easeOutExpo } };
  const close = (run: () => void) => <button type="button" className={styles.close} aria-label={closeLabel} onClick={run}><ItineraryIcon name="close" size={16} /></button>;

  return (
    <div className={className}>
      <div role="alert">
        <AnimatePresence>
          {problem && (
            <motion.div key="problem" className={styles.notice} data-problem="" {...slide}>
              <p>{problem}</p>
              {close(onDismissProblem)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div role="status">
        <AnimatePresence>
          {outcome && (
            // One message, so a new one takes the place of the last without the two standing one above the other.
            <motion.div key="outcome" className={styles.notice} {...slide}>
              <p>{outcome.text}</p>
              {outcome.action && <button type="button" className={styles.action} onClick={outcome.action.run}>{outcome.action.label}</button>}
              {close(onDismissOutcome)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
