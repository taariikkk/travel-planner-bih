"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../../components/language-provider";
import tok from "../../components/tok/tok.module.css";
import type { TripAccommodation } from "../../lib/api";
import { clockOf } from "../../lib/day-schedule";
import { text } from "../../lib/i18n";
import { stayStopId } from "../../lib/trip-map";
import { type Hover, hoverHandlers, useIsHovered } from "./hover";
import { ItineraryIcon } from "./itinerary-icon";
import { itemElementId } from "./itinerary-item";
import { dayElementId } from "./use-days-on-screen";
import styles from "./itinerary.module.css";

/** What the list and the map share about a bed, as they do about a place. */
type OnMap = {
  hover: Hover;
  /** The stop the map shows. */
  chosenId: string | null;
  /** There is no map on the page: showing the hotel opens one over it. */
  mapOpens: boolean;
  onShow(stopId: string): void;
};

type RowProps = OnMap & {
  end: "from" | "to";
  dayNumber: number;
  stay: TripAccommodation;
  /** The word for `at`, for a screen reader. Without a time there is nothing to say. */
  timeLabel: string;
  at: number | null;
  children: ReactNode;
};

/** A bed on the river of a day: the hotel in the morning or the one in the evening. */
function StayRow({ end, dayNumber, stay, timeLabel, at, hover, chosenId, mapOpens, onShow, children }: RowProps) {
  const labels = text[useLanguage()].trips.itinerary;
  const stopId = stayStopId(end, dayNumber);
  const chosen = chosenId === stopId;
  const hovered = useIsHovered(hover, stopId);
  const clock = at === null ? null : clockOf(at);

  return (
    <div id={itemElementId(stopId)} className={styles.stay} data-end={end} data-on={hovered || chosen || undefined} {...hoverHandlers(hover, stopId)}>
      <p className={styles.when}>
        {clock && <><span className={tok.visuallyHidden}>{timeLabel}: </span><span>{clock.time}</span>{clock.nextDay && <small>{labels.nextDay}</small>}</>}
      </p>
      <button
        type="button" id={itemElementId(stopId, "mark")} className={styles.mark} data-bed="" aria-label={labels.night.show(stay.name)}
        {...(mapOpens ? { "aria-haspopup": "dialog" } : { "aria-pressed": chosen })} onClick={() => onShow(stopId)}
      >
        <ItineraryIcon name="bed" size={16} />
      </button>
      {children}
    </div>
  );
}

type StartProps = OnMap & {
  dayNumber: number;
  stay: TripAccommodation;
  /** When to leave; null while it is unknown, or when something else in the day comes before that. */
  leaveAt: number | null;
  /** Leaving is the first thing of the day. */
  leavesFirst: boolean;
};

/** Where the traveller wakes up. It is chosen on the day before, so here it only starts the day. */
export function DayStart({ stay, leaveAt, leavesFirst, ...row }: StartProps) {
  const labels = text[useLanguage()].trips.itinerary.night;
  return (
    <StayRow end="from" stay={stay} timeLabel={labels.leave} at={leavesFirst ? leaveAt : null} {...row}>
      <p className={styles.stayStart}><span>{stay.name}</span> <small>{leavesFirst ? labels.leave : labels.start}</small></p>
    </StayRow>
  );
}

type NightProps = OnMap & {
  dayNumber: number;
  stay: TripAccommodation | null;
  /** When the traveller is there; null without a way back, or while its length is unknown. */
  arrive: number | null;
  onChoose(): void;
};

/** Where the night after the day is spent, or the way to choose it. */
export function NightRow({ dayNumber, stay, arrive, onChoose, ...row }: NightProps) {
  const language = useLanguage();
  const { arrival, night: labels } = text[language].trips.itinerary;
  const { types } = text[language].destinationPage.stays;
  // One id in both states: after a choice the focus goes to what took the place of the button.
  const choose = { type: "button", id: dayElementId(dayNumber, "night"), "aria-haspopup": "dialog", onClick: onChoose } as const;

  if (!stay) {
    return (
      <button {...choose} className={styles.add} data-quiet="">
        <span className={styles.addMark}><ItineraryIcon name="bed" size={16} /></span>
        {labels.add}
      </button>
    );
  }
  return (
    <StayRow end="to" dayNumber={dayNumber} stay={stay} timeLabel={arrival} at={arrive} {...row}>
      <button {...choose} className={styles.open}>
        <span className={styles.name}>{stay.name}</span>
        <span className={styles.facts}><span>{labels.stay}</span> <span>{types[stay.type] ?? stay.type}</span> <span className={styles.change}>{labels.change}</span></span>
      </button>
    </StayRow>
  );
}
