"use client";

import type { Ref } from "react";
import { useLanguage } from "../components/language-provider";
import { text } from "../lib/i18n";
import { type Choice, clampDays, MAX_DAYS, MIN_DAYS } from "../lib/recommendation-choice";
import { ChoicePopover } from "./choice-popover";
import styles from "./recommendations.module.css";

type Trip = Pick<Choice, "days" | "season" | "budget">;

/** "Imam 3 dana, putujem ljeti, budžet je srednji." The underlined words open their choices. */
export function TripSentence({ ref, trip, onChange }: { ref?: Ref<HTMLDivElement>; trip: Trip; onChange: (change: Partial<Trip>) => void }) {
  const t = text[useLanguage()].rec;
  const { days, season, budget } = trip;
  const [have, travelling, spending] = t.trip;

  return (
    <div ref={ref} className={styles.trip}>
      {have[0]}
      <ChoicePopover label={t.tripLabels.days} word={t.daysLabel(days)} after={have[1]} columns={3}>
        <button type="button" aria-label={t.fewerDays} aria-disabled={days === MIN_DAYS || undefined} onClick={() => onChange({ days: clampDays(days - 1) })}>−</button>
        <output className={styles.days}>{t.daysLabel(days)}</output>
        <button type="button" aria-label={t.moreDays} aria-disabled={days === MAX_DAYS || undefined} onClick={() => onChange({ days: clampDays(days + 1) })}>+</button>
        <span className={styles.rule} />
        {t.dayMarks.map(([mark, label]) => (
          <button key={mark} type="button" aria-pressed={days === mark} onClick={() => onChange({ days: mark })}>{label}</button>
        ))}
      </ChoicePopover>
      {travelling[0]}
      <ChoicePopover label={t.tripLabels.season} word={t.seasonWords[season]} after={travelling[1]} columns={4} closesOnPick>
        {t.seasons.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={season === value} onClick={() => onChange({ season: value })}>{label}</button>
        ))}
      </ChoicePopover>
      {spending[0]}
      <ChoicePopover label={t.tripLabels.budget} word={t.budgetWords[budget]} after={spending[1]} columns={3} closesOnPick>
        {t.budgets.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={budget === value} onClick={() => onChange({ budget: value })}>{label}</button>
        ))}
      </ChoicePopover>
    </div>
  );
}
