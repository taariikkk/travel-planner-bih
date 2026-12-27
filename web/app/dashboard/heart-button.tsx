"use client";

import type { MouseEvent } from "react";
import { useLanguage } from "../components/language-provider";
import { text } from "../lib/i18n";
import styles from "./dashboard.module.css";

type Props = {
  name: string;
  large?: boolean;
  /** It is on its way off the list. */
  busy: boolean;
  onClick(event: MouseEvent<HTMLButtonElement>): void;
};

/** Takes something off the list of saved places. */
export function HeartButton({ name, large = false, busy, onClick }: Props) {
  return (
    <button type="button" className={styles.heart} data-large={large || undefined} aria-busy={busy || undefined} aria-label={text[useLanguage()].dashboard.saved.remove(name)} onClick={onClick}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
