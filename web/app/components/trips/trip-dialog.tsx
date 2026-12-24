"use client";

import { motion, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef } from "react";
import { text } from "../../lib/i18n";
import { lockPageScroll } from "../../lib/scroll-lock";
import { useLanguage } from "../language-provider";
import { easeOutExpo } from "../tok/motion-presets";
import styles from "./trip-dialog.module.css";

type Props = {
  open: boolean;
  onClose(): void;
  labelledBy: string;
  /** A panel keeps its height while the list inside it scrolls; on phones it takes the whole screen. */
  variant?: "sheet" | "panel";
  children: ReactNode;
};

/**
 * A native modal dialog for the trip form and its confirmations. Its content lives only while it is open,
 * so every opening starts fresh. The parent decides whether `onClose` really closes it.
 */
export function TripDialog({ open, ...props }: Props) {
  return open ? <OpenDialog {...props} /> : null;
}

function OpenDialog({ onClose, labelledBy, variant = "sheet", children }: Omit<Props, "open">) {
  const labels = text[useLanguage()].trips.form;
  const reduce = useReducedMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlockScroll = lockPageScroll(document.documentElement, window.innerWidth);
    // A panel starts with its search. On touch screens that would raise the keyboard over the list, so there the
    // focus goes to the heading.
    const heading = variant === "panel" && window.matchMedia("(pointer: coarse)").matches ? document.getElementById(labelledBy) : null;
    heading?.setAttribute("autofocus", "");
    dialog.showModal();
    // Also runs when the page changes under an open dialog, so the next page can scroll.
    return () => {
      dialog.close();
      unlockScroll();
      if (opener?.isConnected) opener.focus();
    };
  }, [labelledBy, variant]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      data-variant={variant}
      aria-labelledby={labelledBy}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      onCancel={(event) => {
        // The back gesture on phones; Escape is handled above.
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        // A browser may close the dialog in spite of `cancel`; reopen it and let the parent decide.
        if (event.target !== event.currentTarget || event.currentTarget.open || !event.currentTarget.isConnected) return;
        event.currentTarget.showModal();
        onClose();
      }}
      onPointerDown={(event) => { pressedBackdrop.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        // Selecting text and letting go outside the sheet also ends in a click here; it must not lose the form.
        if (pressedBackdrop.current && event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        className={styles.sheet}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0.18 : 0.45, ease: easeOutExpo }}
      >
        <div className={styles.content}>{children}</div>
        {/* Last in the DOM, so opening the dialog puts the focus on its content. */}
        <button type="button" className={styles.close} aria-label={labels.close} onClick={onClose}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </motion.div>
    </dialog>
  );
}
