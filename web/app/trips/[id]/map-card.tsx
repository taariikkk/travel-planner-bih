"use client";

import { useLanguage } from "../../components/language-provider";
import { formatDistance } from "../../destinations/[slug]/place-format";
import type { TripDay } from "../../lib/api";
import { clockOf, type DayLeg, type DaySchedule, summaryOf } from "../../lib/day-schedule";
import { formatTripDay, text } from "../../lib/i18n";
import { formatDuration } from "../../lib/itinerary";
import { type MapStop, type RouteKind, routeState, stayStopId, stepsFrom } from "../../lib/trip-map";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./map-panel.module.css";

const KINDS = [["walk", "walk"], ["drive", "drive"], ["straight", "straightLine"]] as const satisfies readonly (readonly [RouteKind, string])[];

type Props = {
  day: TripDay;
  stops: readonly MapStop[];
  schedule: DaySchedule;
  /** The kinds of line on the map now. */
  kinds: ReadonlySet<RouteKind>;
  focusId: string | null;
  /** Whether a change is read out. While the list leads the map, it is not what the traveller is listening to. */
  spoken: boolean;
  onFocus(itemId: string | null): void;
};

/** What the map says in words: first the whole day, then every stop of it in order. */
export function MapCard({ day, stops, schedule, kinds, focusId, spoken, onFocus }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const copy = labels.map;
  const stop = stops.find(({ id }) => id === focusId);
  const { back, next } = stepsFrom(stops, focusId);

  function withWay(said: string, leg: DayLeg | null | undefined): string {
    return leg?.minutes ? `${said}, ${(leg.mode === "walk" ? copy.walkHere : copy.driveHere)(formatDuration(leg.minutes))}` : said;
  }

  function aboutStop(stopId: string): string {
    if (stopId === stayStopId("from", day.dayNumber)) return typeof schedule.leave?.at === "number" ? copy.leaveAt(clockOf(schedule.leave.at).time) : copy.noTime;
    if (stopId === stayStopId("to", day.dayNumber)) {
      if (!schedule.back) return copy.sleepHere;
      return withWay(schedule.back.arrive === null ? copy.noTime : copy.backAt(clockOf(schedule.back.arrive).time), schedule.back.leg);
    }
    const { arrive, end, leg } = schedule.stops.find(({ id }) => id === stopId) ?? {};
    return withWay(typeof arrive === "number" && typeof end === "number" ? copy.stay(clockOf(arrive).time, clockOf(end).time) : copy.noTime, leg);
  }

  function aboutDay(): string {
    const { travelMinutes, travelMetres } = summaryOf(schedule);
    switch (routeState(schedule)) {
      case "empty": return copy.empty(day.dayNumber);
      case "single": return copy.single;
      case "known": return `${formatDistance((travelMetres ?? 0) / 1000, language)}, ${labels.travel(formatDuration(travelMinutes ?? 0))}`;
      case "pending": return labels.leg.pending;
      case "partly": return copy.partly;
      case "straight": return copy.straight;
    }
  }

  const step = (target: string | null | undefined, label: string, icon: "back" | "next") => (
    // Out of reach it keeps the focus of whoever has just come to the end of the day.
    <button type="button" className={styles.step} aria-label={label} aria-disabled={target === undefined || undefined} onClick={() => { if (target !== undefined) onFocus(target); }}>
      <ItineraryIcon name={icon} />
    </button>
  );

  return (
    <div className={styles.card}>
      <div className={styles.walk}>
        {stops.length > 0 && step(back, back === null ? copy.backToDay : copy.back, "back")}
        <p className={styles.about} aria-live={spoken ? "polite" : "off"} aria-atomic="true">
          <strong>{stop ? (stop.number === null ? stop.name : copy.stop(stop.number, stop.name)) : formatTripDay(day.dayNumber, day.date, language)}</strong>
          <span>{stop ? aboutStop(stop.id) : aboutDay()}</span>
        </p>
        {stops.length > 0 && step(next, copy.next, "next")}
      </div>
      {kinds.size > 0 && (
        <>
          <p className={styles.legend}>
            {KINDS.map(([kind, name]) => kinds.has(kind) && <span key={kind}><i data-kind={kind} />{copy[name]}</span>)}
          </p>
          <p className={styles.caution}>{labels.leg.caution}</p>
        </>
      )}
    </div>
  );
}
