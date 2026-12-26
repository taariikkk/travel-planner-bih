"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { easeOutExpo } from "../components/tok/motion-presets";
import styles from "./auth.module.css";

/** Makes room for a message below a field or the form, and closes the room again when the message goes. */
export function Unfold({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  const closed = { height: 0, opacity: 0 };
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.div
          key="message"
          className={styles.unfold}
          initial={reduce ? false : closed}
          animate={{ height: "auto", opacity: 1 }}
          exit={closed}
          transition={{ duration: reduce ? 0 : 0.45, ease: easeOutExpo }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
