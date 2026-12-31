import Link from "next/link";
import type { ReactNode, Ref } from "react";
import tok from "../components/tok/tok.module.css";
import type { TripBudget } from "../lib/api";
import { type BudgetFigure, figureNote, toEur } from "../lib/budget";
import type { TripTiming } from "../lib/dashboard";
import { formatEur, formatKm, keepAmounts, type Language, text } from "../lib/i18n";
import { ItineraryIcon } from "../trips/[id]/itinerary-icon";
import styles from "./budget.module.css";

/** What stands above the number, which finishes the sentence. Among all budgets the plan is told below it. */
function headline({ kind, amountKm }: BudgetFigure, plannedKm: number | null, short: boolean, language: Language): string {
  const labels = text[language].budget.details;
  if (plannedKm === null) return amountKm > 0 ? labels.spentSoFar : labels.nothingYet;
  if (short) return kind === "over" ? labels.over : labels.left;
  return kind === "over" ? labels.overPlan(formatKm(plannedKm, language)) : labels.leftOf(formatKm(plannedKm, language));
}

type TitleProps = {
  figure: BudgetFigure;
  plannedKm: number | null;
  /** The trip, where this is one of many. On its own page the name stands on the photo. */
  of?: string;
  language: Language;
};

/** The large amount as a sentence. The drawing of it is hidden from screen readers, so here it is once more in words. */
export function BudgetTitle({ figure, plannedKm, of, language }: TitleProps) {
  const empty = plannedKm === null && figure.amountKm === 0;
  const sentence = (
    <>
      {keepAmounts(headline(figure, plannedKm, of !== undefined, language))}
      {!empty && <span className={tok.visuallyHidden}> {formatKm(figure.amountKm, language)}</span>}
    </>
  );
  if (of === undefined) return <h1 className={styles.title} data-part="title" tabIndex={-1}>{sentence}</h1>;
  return <h2 className={styles.title} data-part="title"><span className={styles.whose}>{of}</span> {sentence}</h2>;
}

type NoteProps = { budget: Pick<TripBudget, "plannedKm" | "totalKm" | "travelers" | "dayCount">; figure: BudgetFigure; timing: TripTiming; showEur: boolean; /** The title has said it already. */ knowsPlan: boolean; language: Language };

/** What the number means for the traveller. */
export function budgetNote({ budget, figure, timing, showEur, knowsPlan, language }: NoteProps): string {
  const labels = text[language].budget.details;
  const note = figureNote(budget, timing);
  const km = (amount: number) => formatKm(amount, language);
  const sentences = showEur && figure.amountKm > 0 ? [labels.inEur(formatEur(toEur(figure.amountKm), language))] : [];
  if (!knowsPlan && budget.plannedKm !== null) sentences.push(labels.planIs(km(budget.plannedKm)));
  if (note?.kind === "more-days") sentences.push(labels.moreDays(note.days, km(note.dailyKm)));
  if (note?.kind === "all-days") sentences.push(labels.allDays(note.days, km(note.dailyKm)));
  if (note?.kind === "last-day") sentences.push(labels.lastDay);
  if (note?.kind === "spent") sentences.push(labels.spent);
  if (note?.kind === "empty") sentences.push(labels.start);
  if (note?.kind === "total") sentences.push(labels.total(km(note.totalKm), note.eachKm === null ? null : km(note.eachKm)));
  if (note?.kind === "each") sentences.push(labels.each(km(note.eachKm)));
  return keepAmounts(sentences.join(" "));
}

export function BackToBudgets({ language }: { language: Language }) {
  return <Link href="/budget" scroll={false} className={styles.back}><ItineraryIcon name="back" /><span>{text[language].budget.details.back}</span></Link>;
}

/** What stands under the number. Its height is set by the drawing, so that the bands glide when it changes. */
export function UnderNumber({ ref, children }: { ref?: Ref<HTMLDivElement>; children: ReactNode }) {
  return <div ref={ref} className={styles.under} data-part="slot" data-open=""><div className={styles.underInside} data-part="inside">{children}</div></div>;
}
