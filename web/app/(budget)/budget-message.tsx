"use client";

import { useEffect, useState } from "react";
import { Tick } from "../components/tok/tick";
import type { BudgetMessage as Message } from "../lib/budget-store";
import { formatKm, keepAmounts, type Language, text } from "../lib/i18n";
import styles from "./budget.module.css";

/** How long there is to take a change back, and how long still after somebody has looked at it. */
const STAYS_MS = 8000;
const AFTER_LOOK_MS = 3000;

const FAILED: ReadonlySet<Message["kind"]> = new Set(["not-undone", "not-saved", "expense-gone"]);

function messageText({ kind, expense, plannedKm }: Message, language: Language): string {
  const { said, categories, spentOn } = text[language].budget;
  if (kind === "added" && expense) return said.added(formatKm(expense.amountKm, language), spentOn[expense.category]);
  if (kind === "removed" && expense) return said.removed(expense.description ?? categories[expense.category]);
  if (kind === "plan") return plannedKm == null ? said.planRemoved : said.plan(formatKm(plannedKm, language));
  if (kind === "expense-gone") return said.expenseGone;
  if (kind === "not-saved") return expense ? said.notAdded(formatKm(expense.amountKm, language), spentOn[expense.category]) : said.notSaved;
  return kind === "not-undone" ? said.notUndone : said.changed;
}

type Props = {
  message: Message;
  /** The name of its trip, when that is not the one on the screen. */
  of?: string;
  sending: boolean;
  language: Language;
  onUndo(): void;
  onLeave(): void;
};

/** What the last change did, and the way back. It waits for as long as the mouse or the focus is on it. Give it the message's id as its key. */
export function BudgetMessage({ message, of, sending, language, onUndo, onLeave }: Props) {
  const [held, setHeld] = useState(false);
  const [looked, setLooked] = useState(false);
  const waits = held || sending;

  useEffect(() => {
    if (waits) return;
    const timer = window.setTimeout(onLeave, looked ? AFTER_LOOK_MS : STAYS_MS);
    return () => window.clearTimeout(timer);
  }, [waits, looked, onLeave]);

  const { said } = text[language].budget;
  const what = messageText(message, language);
  const hold = () => { setHeld(true); setLooked(true); };
  return (
    <div className={styles.message} onPointerEnter={hold} onPointerLeave={() => setHeld(false)} onFocus={hold} onBlur={() => setHeld(false)}>
      {!FAILED.has(message.kind) && <Tick />}
      <p>{keepAmounts(of === undefined ? what : said.elsewhere(of, what))}</p>
      {message.canUndo && <button type="button" className={styles.undo} aria-disabled={sending || undefined} onClick={() => { if (!sending) onUndo(); }}>{said.undo}</button>}
    </div>
  );
}
