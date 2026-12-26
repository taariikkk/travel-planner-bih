"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import { formatDistance } from "../../destinations/[slug]/place-format";
import type { ItineraryItem } from "../../lib/api";
import { automaticMode, type DayNights } from "../../lib/day-schedule";
import { text } from "../../lib/i18n";
import { distanceBetween, itemName } from "../../lib/itinerary";
import { shortestOrder } from "../../lib/shortest-order";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./itinerary.module.css";

const TOOLS = { kmBetween: distanceBetween, automaticMode };
const spotOf = ({ id, latitude, longitude }: { id: string; latitude: number; longitude: number }) => ({ id, latitude, longitude });

type Props = {
  items: readonly ItineraryItem[];
  /** The ways from and to the hotel count too: an order that is shorter only up to its last place saves nothing. */
  nights: DayNights;
  onApply(itemIds: string[]): void;
};

/** Offers an order of the day with less travel, only when there is one. Nothing changes before it is applied. */
export function OrderOffer({ items, nights, onApply }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary.order;
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  /** All that the order depends on, so typing a note does not work it out again. */
  const day = JSON.stringify([
    items.map(({ id, startTime, travelMode, place }) => ({ id, startTime, travelMode, place: place && spotOf(place) })),
    { from: nights.from && spotOf(nights.from), to: nights.to && spotOf(nights.to) },
  ]);
  const offer = useMemo(() => {
    const [planned, around] = JSON.parse(day) as [Parameters<typeof shortestOrder>[0], DayNights];
    return shortestOrder(planned, TOOLS, around);
  }, [day]);
  const [shownFor, setShownFor] = useState<string | null>(null);
  // Any change to the day closes the preview, for good: it must not open again when that change is undone.
  if (shownFor !== null && shownFor !== day) setShownFor(null);
  if (!offer) return null;

  const open = shownFor === day;
  const distance = (km: number) => (km === 0 ? "0 km" : formatDistance(km, language));
  const { itemIds, before, after } = offer;

  return (
    <>
      <button
        ref={button} type="button" className={styles.add} data-quiet="" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setShownFor(open ? null : day)}
      >
        <span className={styles.addMark}><ItineraryIcon name="swap" size={16} /></span>
        {labels.offer}
      </button>
      {open && (
        <div id={panelId} className={styles.offer} role="group" aria-label={labels.offer}>
          <div className={styles.offerFacts}>
            {before.walkKm + after.walkKm > 0 && <p>{labels.walk(distance(before.walkKm), distance(after.walkKm))}</p>}
            {before.driveKm + after.driveKm > 0 && <p>{labels.drive(distance(before.driveKm), distance(after.driveKm))}</p>}
          </div>
          <ol className={styles.offerItems}>
            {itemIds.map((id, index) => {
              const item = items.find((other) => other.id === id);
              return item && <li key={id} data-moved={items[index] !== item || undefined}>{itemName(item)}</li>;
            })}
          </ol>
          <p className={styles.offerNote}>{labels.note}</p>
          <div className={styles.offerActions}>
            <button type="button" className={styles.done} data-primary="" onClick={() => onApply(itemIds)}>{labels.apply}</button>
            <button type="button" className={styles.quiet} onClick={() => { setShownFor(null); button.current?.focus(); }}>{labels.cancel}</button>
          </div>
        </div>
      )}
    </>
  );
}
