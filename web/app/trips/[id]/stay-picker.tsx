"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import { Stepper } from "../../components/trips/stepper";
import { formatDistance } from "../../destinations/[slug]/place-format";
import { sortStays, STAYS_ANCHOR } from "../../lib/accommodations";
import type { Accommodation, TripDetails } from "../../lib/api";
import { formatKmRange, text } from "../../lib/i18n";
import { distanceBetween, lastPlaceBefore, nearestTo } from "../../lib/itinerary";
import { type Night, nightsAhead, nightsAround, otherStays, stayChange } from "../../lib/trip-nights";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./place-picker.module.css";

type Props = {
  trip: TripDetails;
  /** The night after this day is being chosen. */
  dayNumber: number;
  titleId: string;
  /** The stays of a destination, kept between openings. */
  loadStays(destinationId: string): Promise<Accommodation[]>;
  onChoose(nights: Night[]): void;
  /** Where the choice is saved before the dialog closes: why it was not. */
  problem?: string | null;
  /** The choice is on its way. */
  saving?: boolean;
};

/** Where to sleep after a day, and for how many nights from it on. One tap on a stay chooses it. */
export function StayPicker({ trip, dayNumber, titleId, loadStays, onChoose, problem = null, saving = false }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary.stays;
  const { days, destinations } = trip;
  const current = nightsAround(days, dayNumber).to;
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Fixed while the picker is open, like the list of places.
  const [start] = useState(() => {
    const near = current ?? lastPlaceBefore(days, dayNumber, null);
    return {
      nights: nightsAhead(trip, dayNumber),
      origin: lastPlaceBefore(days.filter((day) => day.dayNumber === dayNumber), dayNumber, null),
      townId: ((near && nearestTo(destinations, near)) ?? destinations[0])?.id,
    };
  });
  const [nights, setNights] = useState(start.nights);
  const [townId, setTownId] = useState(start.townId);
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Accommodation[] | "error">>(() => new Map());
  const [attempt, setAttempt] = useState(0);
  const town = destinations.find(({ id }) => id === townId) ?? destinations[0];
  const stays = town && loaded.get(town.id);
  const longest = days.length - dayNumber + 1;
  const last = dayNumber + nights - 1;
  const replaced = otherStays(days, dayNumber, nights, current?.id ?? null);

  // The dialog gives the focus to whoever asks for it, else to the first button, and here that one takes the stay away.
  useEffect(() => { headingRef.current?.setAttribute("autofocus", ""); }, []);

  const wanted = town?.id;
  useEffect(() => {
    if (wanted === undefined) return;
    let stale = false;
    loadStays(wanted).catch(() => "error" as const).then((answer) => {
      if (!stale) setLoaded((known) => new Map(known).set(wanted, answer));
    });
    return () => { stale = true; };
  }, [attempt, loadStays, wanted]);

  function retry() {
    setLoaded(new Map());
    setAttempt((count) => count + 1);
  }

  /** Only its own nights: with more of them on the counter the ones after it belong to another stay. */
  function takeOut() {
    onChoose(stayChange(days, dayNumber, Math.min(nights, start.nights), null));
  }

  function facts(stay: Accommodation): string {
    const type = text[language].destinationPage.stays.types[stay.type] ?? stay.type;
    const distance = formatDistance(stay.distanceKm, language);
    if (!distance) return type;
    return `${type}, ${start.origin ? labels.fromPlace(distance) : text[language].destinationPage.explorer.fromCentre(distance)}`;
  }

  function stayRows(): ReactNode {
    if (!town) return <p className={styles.state}>{labels.noDestinations}</p>;
    if (stays === undefined) return <p role="status" className={styles.state}>{text[language].destinationPage.stays.loading}</p>;
    if (stays === "error") {
      return (
        <div className={styles.state}>
          <p role="alert">{text[language].destinationPage.stays.error}</p>
          <button type="button" className={styles.quiet} onClick={retry}>{text[language].trips.retry}</button>
        </div>
      );
    }
    if (stays.length === 0) return <p className={styles.state}>{labels.none(town.name)}</p>;
    const { origin } = start;
    const placed = origin ? stays.map((stay) => ({ ...stay, distanceKm: distanceBetween(origin, stay) })) : stays;
    return (
      <>
        <ul className={styles.rows}>
          {sortStays(placed, "distance").map((stay) => {
            const { id, name, type, latitude, longitude, pricePerNight: { minKm, maxKm } } = stay;
            const chosen = id === current?.id;
            return (
              <li key={id}>
                <button
                  type="button" className={`${styles.row} ${styles.town}`} aria-current={chosen || undefined}
                  onClick={() => onChoose(stayChange(days, dayNumber, nights, { id, name, type, latitude, longitude }))}
                >
                  <span className={styles.rowIcon}><ItineraryIcon name={chosen ? "check" : "bed"} size={19} /></span>
                  <span className={styles.rowText}>
                    <span className={styles.rowName}>{name}</span>
                    <span className={styles.rowFacts}>{facts(stay)}</span>
                    {chosen && <span className={styles.rowPlanned}>{labels.current}</span>}
                  </span>
                  <span className={styles.price}>{formatKmRange({ min: minKm, max: maxKm }, language)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className={styles.attribution}>
          {labels.prices} <Link href={`/destinations/${town.slug}#${STAYS_ANCHOR}`}>{labels.details(town.name)}</Link>
        </p>
      </>
    );
  }

  return (
    <div className={styles.picker} aria-busy={saving || undefined}>
      <header className={styles.head}>
        <h2 ref={headingRef} id={titleId} tabIndex={-1}>{labels.title(dayNumber)}</h2>
        <div role="alert">{problem && <p className={styles.problem}>{problem}</p>}</div>
      </header>

      {(town || current) && (
        <div className={styles.nights}>
          {longest > 1 && <Stepper label={labels.nights} value={nights} max={longest} onChange={setNights} />}
          <p role="status">
            {labels.span(dayNumber, last)}
            {replaced.length > 0 && <strong>{labels.replaces(replaced)}</strong>}
          </p>
        </div>
      )}
      {current && (
        <div className={styles.now}>
          <p>{labels.now(current.name)}</p>
          {nights !== start.nights && (
            <button type="button" className={styles.quiet} onClick={() => onChoose(stayChange(days, dayNumber, nights, current))}>{labels.keep(nights)}</button>
          )}
          <button type="button" className={styles.quiet} aria-label={labels.removeLabel(current.name)} onClick={takeOut}>{labels.remove}</button>
        </div>
      )}
      {destinations.length > 1 && (
        <div className={styles.chips} role="group" aria-label={labels.towns}>
          {destinations.map(({ id, name }) => (
            <button key={id} type="button" className={styles.chip} aria-pressed={id === town?.id} onClick={() => setTownId(id)}>{name}</button>
          ))}
        </div>
      )}
      <div className={styles.list}>{stayRows()}</div>
    </div>
  );
}
