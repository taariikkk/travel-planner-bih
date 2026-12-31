"use client";

import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { easeOutExpo } from "../components/tok/motion-presets";
import styles from "./budget.module.css";

const HIDDEN = { y: "106%" };

/** On a phone the plan comes from below, so that the number stays in sight while it is being changed. */
export function PlanSheet({ open, still, children }: { open: boolean; still: boolean; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className={styles.sheet} initial={still ? false : HIDDEN} animate={{ y: 0 }} exit={still ? undefined : HIDDEN} transition={{ duration: still ? 0 : 0.5, ease: easeOutExpo }}>
          <AboveKeyboard>{children}</AboveKeyboard>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The keyboard covers the foot of the screen without telling the layout, so the sheet makes that much room below. */
function AboveKeyboard({ children }: { children: ReactNode }) {
  const inside = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    const lift = () => { if (inside.current) inside.current.style.paddingBottom = `${Math.max(0, window.innerHeight - seen.height - seen.offsetTop).toFixed(0)}px`; };
    const left = new AbortController();
    for (const event of ["resize", "scroll"]) seen.addEventListener(event, lift, { signal: left.signal });
    lift();
    return () => left.abort();
  }, []);
  return <div ref={inside}>{children}</div>;
}
