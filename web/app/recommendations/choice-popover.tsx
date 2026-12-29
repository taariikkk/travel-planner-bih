"use client";

import { type FocusEvent, type MouseEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import styles from "./recommendations.module.css";

type Props = {
  /** What the word is about, for people who only hear it: "Sezona: ljeti". */
  label: string;
  word: string;
  /** Follows the word and never starts a line without it: a comma, the full stop. */
  after: string;
  /** How many choices stand in one row on a phone. */
  columns: 3 | 4;
  /** Where one press is the whole answer. The focus goes back to the word. */
  closesOnPick?: boolean;
  children: ReactNode;
};

/** A word of the sentence that opens a small choice under it. A disclosure, not an ARIA menu, so Tab moves through it as usual. */
export function ChoicePopover({ label, word, after, columns, closesOnPick, children }: Props) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function onPick(event: MouseEvent<HTMLSpanElement>) {
    if (!closesOnPick || !(event.target instanceof Element) || !event.target.closest("button")) return;
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  }

  function onBlur(event: FocusEvent<HTMLSpanElement>) {
    if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  return (
    <span className={styles.together}>
      <span ref={root} className={styles.pick} onBlur={onBlur}>
        <button
          ref={button}
          type="button"
          className={styles.edit}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-label={`${label}: ${word}`}
          onClick={() => setOpen(!open)}
        >
          {word}
        </button>
        {open && <span id={id} className={styles.pop} role="group" aria-label={label} data-columns={columns} onClick={onPick}>{children}</span>}
      </span>
      {after}
    </span>
  );
}
