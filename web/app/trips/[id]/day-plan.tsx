"use client";

import { motion, Reorder } from "motion/react";
import type { ReactNode } from "react";
import { useLanguage } from "../../components/language-provider";
import { springSnappy } from "../../components/tok/motion-presets";
import type { ItineraryItem as Item, TripAccommodation, TripDay } from "../../lib/api";
import { clockOf, type DaySchedule, legsOf, summaryOf } from "../../lib/day-schedule";
import { formatTripDay, text } from "../../lib/i18n";
import { formatDuration, ITINERARY_LIMITS } from "../../lib/itinerary";
import { DayLight } from "./day-light";
import type { Hover } from "./hover";
import { ItineraryIcon } from "./itinerary-icon";
import { WayBack } from "./leg-row";
import { DayStart, NightRow } from "./night-row";
import { OrderOffer } from "./order-offer";
import type { LightOfDay } from "./use-day-light";
import { dayElementId } from "./use-days-on-screen";
import styles from "./itinerary.module.css";

type Props = {
  day: TripDay;
  /** As they are on screen, also while one of them is held. */
  items: readonly Item[];
  /** Where the traveller wakes up and where the night after the day is spent. */
  nights: { from: TripAccommodation | null; to: TripAccommodation | null };
  /** When the traveller gets where; while an item is held, as it was before. */
  schedule: DaySchedule;
  /** Missing while the day has no date, or nothing says where it is. */
  light: LightOfDay | undefined;
  /** Where the weather comes from is said once, at the end of the last day. */
  credit: boolean;
  chosenId: string | null;
  hover: Hover;
  /** There is no map on the page: showing a hotel opens one over it. */
  mapOpens: boolean;
  /** Shows a hotel on the map. */
  onShow(stopId: string): void;
  onChooseStay(): void;
  onRetry(): void;
  onReorder(itemIds: string[]): void;
  onAdd(): void;
  onShorten(itemIds: string[]): void;
  /** The items, each a `Reorder.Item`. */
  children: ReactNode;
};

/**
 * One day: its date and what it adds up to, its items between the hotels it starts and ends at, and above the second one
 * what can be done with the whole day.
 */
export function DayPlan({
  day, items, nights, schedule, light, credit, chosenId, hover, mapOpens, onShow, onChooseStay, onRetry, onReorder, onAdd, onShorten, children,
}: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const { dayNumber } = day;
  const { stops, leave, back } = schedule;
  const bed = { dayNumber, hover, chosenId, mapOpens, onShow };
  const title = formatTripDay(dayNumber, day.date, language);
  const planned = items.length > 0;
  const full = items.length >= ITINERARY_LIMITS.itemsPerDay;

  return (
    <section
      id={dayElementId(dayNumber)} data-day={dayNumber} data-planned={planned || undefined}
      className={styles.day} aria-labelledby={dayElementId(dayNumber, "title")}
    >
      <div className={styles.dayBody}>
        {/* Glides with the items below it when a day above grows or shrinks. */}
        <motion.div layout="position" transition={springSnappy} className={styles.dayHead}>
          <h3 id={dayElementId(dayNumber, "title")} tabIndex={-1} className={styles.dayTitle}>{title}</h3>
          <p>{planned ? labels.count(items.length) : labels.freeDay}</p>
          {((planned && stops.length > 0) || back) && <DaySummary schedule={schedule} onRetry={onRetry} />}
          {light && <DayLight light={light} items={items} stops={stops} chosenId={chosenId} hover={hover} />}
        </motion.div>
        {nights.from && leave && (
          <motion.div layout="position" transition={springSnappy}>
            <DayStart {...bed} stay={nights.from} leaveAt={leave.at} leavesFirst={stops.length === 0 || stops[0].number !== null} />
          </motion.div>
        )}
        <div className={styles.stops}>
          <Reorder.Group
            as="ol" axis="y" aria-label={labels.planFor(title)} className={styles.items} data-empty={!planned || undefined}
            values={items.map((item) => item.id)} onReorder={onReorder}
          >
            {children}
          </Reorder.Group>
          {!planned && <p className={styles.emptyDay}>{labels.emptyDay}</p>}
        </div>
        <motion.div layout="position" transition={springSnappy} className={styles.dayFoot}>
          <button
            type="button" id={dayElementId(dayNumber, "add")} className={styles.add} aria-haspopup="dialog" aria-disabled={full || undefined}
            onClick={() => { if (!full) onAdd(); }}
          >
            <span className={styles.addMark}><ItineraryIcon name="plus" size={16} /></span>
            {planned ? labels.add : labels.addFirst}
          </button>
          {full && <p className={styles.full}>{labels.dayFull(ITINERARY_LIMITS.itemsPerDay)}</p>}
          {day.items.length > 2 && <OrderOffer items={day.items} nights={nights} onApply={onShorten} />}
          {back && <WayBack leg={back.leg} />}
          <NightRow {...bed} stay={nights.to} arrive={back?.arrive ?? null} onChoose={onChooseStay} />
          {legsOf(schedule).some((leg) => leg.metres) && <RouteNote />}
          {credit && <WeatherNote />}
        </motion.div>
      </div>
    </section>
  );
}

/** When the day ends and how much of it goes to travel. */
function DaySummary({ schedule, onRetry }: { schedule: DaySchedule; onRetry(): void }) {
  const labels = text[useLanguage()].trips.itinerary;
  const { end, travelMinutes } = summaryOf(schedule);
  const clock = end === null ? null : clockOf(end);
  return (
    <>
      <p>{clock ? labels.ends(clock.time, clock.nextDay) : labels.endUnknown}</p>
      {travelMinutes !== null && travelMinutes > 0 && <p>{labels.travel(formatDuration(travelMinutes))}</p>}
      {legsOf(schedule).some((leg) => leg.state === "down") && (
        <p className={styles.retry}>{labels.leg.failed} <button type="button" className={styles.quiet} onClick={onRetry}>{labels.leg.retry}</button></p>
      )}
    </>
  );
}

/** The licence of the weather asks for its source. */
function WeatherNote() {
  return (
    <p className={styles.routeNote}>
      {text[useLanguage()].trips.itinerary.light.source}:{" "}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>,{" "}
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
    </p>
  );
}

/** Mapbox asks for both wherever its routes are shown. */
function RouteNote() {
  const labels = text[useLanguage()].trips.itinerary.leg;
  return (
    <p className={styles.routeNote}>
      {labels.caution}{" "}
      <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noreferrer">© Mapbox</a>{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </p>
  );
}
