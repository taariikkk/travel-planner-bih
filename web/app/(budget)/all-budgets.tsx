"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticLink } from "../components/tok/magnetic-link";
import { useMedia } from "../dashboard/use-media";
import { budgetFigure, EXPENSE_CATEGORIES, sumKm } from "../lib/budget";
import { WIDE_QUERY } from "../lib/budget-scene";
import { formatAmount, formatKm, keepAmounts, type Language, text } from "../lib/i18n";
import { createBudgetDrawing } from "./budget-drawing";
import { BudgetNumber, BudgetPour } from "./budget-number";
import { BackToBudgets, UnderNumber } from "./budget-words";
import styles from "./budget.module.css";
import { EmptyBands } from "./category-bands";
import { createPhotosDrawing } from "./photos-drawing";
import { type RowTrip, TripName, TripRows } from "./trip-rows";

/** What all trips have cost. Beside the sum of a day the only one that is not from the server, which would need a second answer for it. */
export function AllTogether({ trips, language }: { trips: readonly RowTrip[]; language: Language }) {
  const totalKm = sumKm(trips.map((trip) => trip.totalKm));
  if (trips.length < 2 || totalKm === 0) return null;
  return <p className={styles.together}>{keepAmounts(text[language].budget.rows.together(formatKm(totalKm, language)))}</p>;
}

const nobody = new Set<string>();
const nothing = () => {};

/** The page without a budget: everything has its place, and nothing in it. */
function EmptyPage({ opened, busy = false, title, children }: { opened: boolean; busy?: boolean; title?: string; children: ReactNode }) {
  const language = useLanguage();
  const wide = useMedia(WIDE_QUERY);
  const scene = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!scene.current) return;
    const drawing = createBudgetDrawing(scene.current, { still: true });
    const photos = createPhotosDrawing(scene.current, { still: true });
    photos.show({ open: opened ? "" : null, chosen: "" });
    if (!busy) {
      const byCategory = EXPENSE_CATEGORIES.map((category) => ({ category, amountKm: 0 }));
      drawing.show({ tripId: "", figure: budgetFigure(null, 0), plannedKm: null, byCategory, write: (km) => formatAmount(km, language, "always") });
    }
    return () => {
      drawing.destroy();
      photos.destroy();
    };
  }, [opened, busy, language, wide]);

  return (
    <main className={styles.page} aria-busy={busy || undefined}>
      <div className={styles.wrap}>
        <div ref={scene} className={styles.scene} data-view={opened ? "trip" : "all"}>
          {opened && <TripName trip={null} failed={nobody} language={language} />}
          <div className={styles.side} data-part="side">
            {opened && <BackToBudgets language={language} />}
            <h1 className={styles.title} data-part="title">{title}</h1>
            <BudgetNumber language={language} loading={busy} />
            <UnderNumber>{children}</UnderNumber>
            <EmptyBands language={language} />
          </div>
          <TripRows trips={[null]} opened={opened} chosen="" onPoint={nothing} language={language} today="" wide={wide} showEur={false} failed={nobody} onFail={nothing} />
          <BudgetPour />
        </div>
      </div>
    </main>
  );
}

/** The place of everything that is on its way: bands without a colour, and room for the number. */
export function LoadingBudget({ opened }: { opened: boolean }) {
  return <EmptyPage opened={opened} busy><p role="status" className={styles.loading}>{text[useLanguage()].budget.loading}</p></EmptyPage>;
}

/** Budgets belong to trips, so the first step is one of those. */
export function NoTrips() {
  const labels = text[useLanguage()].budget;
  return <EmptyPage opened={false} title={labels.emptyTitle}><div className={styles.actions}><MagneticLink href="/trips">{labels.emptyAction}</MagneticLink></div></EmptyPage>;
}
