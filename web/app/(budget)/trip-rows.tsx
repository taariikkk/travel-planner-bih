"use client";

import Link from "next/link";
import { memo, type PointerEvent, useEffect, useRef, useState } from "react";
import { BihLocator } from "../components/bih-locator";
import { PhotoCredit } from "../components/tok/photo-credit";
import { DestinationPhoto } from "../destinations/[slug]/destination-photo";
import type { TripBudgetSummary } from "../lib/api";
import { planState, toEur } from "../lib/budget";
import { headsForSide, rowSum } from "../lib/budget-rows";
import { photoFocus } from "../lib/commons-image";
import { tripTiming } from "../lib/dashboard";
import { formatEur, formatRowSum, formatTripDates, formatTripState, keepAmounts, type Language, text } from "../lib/i18n";
import { creditedPhoto } from "../lib/photo-credit";
import styles from "./budget.module.css";

export type RowTrip = Omit<TripBudgetSummary, "updatedAt">;

/** From so many letters on, a title gets smaller type. */
const LONG_TITLE = { m: 26, s: 52 } as const;
const titleSize = (title: string) => (title.length > LONG_TITLE.s ? "s" : title.length > LONG_TITLE.m ? "m" : "l");

/** The header lies over the upper end of the budget. */
const UNDER_HEADER = 80;
/** A mouse that seems to be on its way to the budget chooses the row under it only when it stays there for so long. */
const STAYS_MS = 180;

const budgetPath = (tripId: string) => `/trips/${encodeURIComponent(tripId)}/budget`;

type Shared = {
  language: Language;
  today: string;
  wide: boolean;
  showEur: boolean;
  /** Addresses of photos that did not load. The country stands in their place, and a photo that is not there needs no credit. */
  failed: ReadonlySet<string>;
  onFail(src: string): void;
};

function photoOf(trip: RowTrip | null, failed: ReadonlySet<string>) {
  const credited = creditedPhoto(trip?.destination?.imageUrl, trip?.destination?.imageAttribution);
  return credited && !failed.has(credited.src) ? credited : null;
}

type Props = Shared & {
  /** In their order. Null holds the place of one that is not known yet. */
  trips: readonly (RowTrip | null)[];
  /** The page of a trip is open, and this list only holds its photo. */
  opened: boolean;
  chosen: string | null;
  /** The mouse or the focus is on another trip. */
  onPoint(tripId: string): void;
};

/** Every trip as a strip of its photo, which leads to its budget. On the page of a trip that photo is all there is of them. */
export const TripRows = memo(function TripRows({ trips, opened, chosen, onPoint, language, today, wide, showEur, failed, onFail }: Props) {
  const mouse = useRef({ x: 0, y: 0, dx: 0, dy: 0, timer: 0 });
  useEffect(() => {
    const { current } = mouse;
    return () => window.clearTimeout(current.timer);
  }, []);

  function follow(event: PointerEvent<HTMLUListElement>) {
    if (event.pointerType !== "mouse" || !wide || opened) return;
    const last = mouse.current;
    const { clientX: x, clientY: y } = event;
    // One step says little about the way of a hand.
    Object.assign(last, { x, y, dx: 0.6 * last.dx + 0.4 * (x - last.x), dy: 0.6 * last.dy + 0.4 * (y - last.y) });
    const tripId = (event.target as Element).closest<HTMLElement>("[data-trip]")?.dataset.trip;
    window.clearTimeout(last.timer);
    if (!tripId || tripId === chosen) return;
    const side = { edge: event.currentTarget.getBoundingClientRect().right, top: UNDER_HEADER, bottom: window.innerHeight };
    if (headsForSide(last, side)) last.timer = window.setTimeout(() => onPoint(tripId), STAYS_MS);
    else onPoint(tripId);
  }

  return (
    <ul
      className={styles.rows} data-part="rows" aria-label={text[language].budget.rows.label} inert={opened}
      onPointerEnter={({ clientX: x, clientY: y }) => Object.assign(mouse.current, { x, y, dx: 0, dy: 0 })} onPointerMove={follow} onPointerLeave={() => window.clearTimeout(mouse.current.timer)}
    >
      {trips.map((trip, index) => (
        <TripRow
          key={trip?.tripId ?? "none"} trip={trip} first={index === 0} opened={opened && trip?.tripId === chosen} onPoint={onPoint}
          language={language} today={today} wide={wide} showEur={showEur} failed={failed} onFail={onFail}
        />
      ))}
    </ul>
  );
});

type RowProps = Shared & { trip: RowTrip | null; first: boolean; opened: boolean; onPoint(tripId: string): void };

const SOON = { loading: "eager", fetchPriority: "high" } as const;
const shared = { alt: "", widest: 1920, className: styles.image } as const;

const TripRow = memo(function TripRow({ trip, first, opened, onPoint, language, today, wide, showEur, failed, onFail }: RowProps) {
  const labels = text[language].trips;
  const photo = photoOf(trip, failed);
  // The photo of a trip is larger than that of its row. A browser empties an image whose address changes, so the larger one
  // comes over the other. Whoever came straight to the trip needs only the larger one.
  const [direct] = useState(opened);
  const [large, setLarge] = useState(opened);
  if (opened && !large) setLarge(true);
  const timing = trip && tripTiming(trip, today);
  const sum = trip && timing && rowSum(planState(trip.plannedKm, trip.totalKm), trip, timing);
  const [spent, rest] = sum ? formatRowSum(sum, language, !wide) : ["", null];
  // "952 KM od 1.400 KM" is one sentence, "Plan 900 KM, ništa potrošeno" is not.
  const apart = sum && rest && (sum.kind === "nothing" || sum.kind === "only-plan" || sum.kind === "over");

  return (
    <li className={styles.row} data-part="row" data-trip={trip?.tripId ?? ""}>
      <div className={styles.ground} data-part="ground" />
      <div className={styles.picture} data-part="picture" data-empty={photo ? undefined : ""} data-focus={photo ? photoFocus(photo.src) : undefined}>
        <div className={styles.frame} data-part="frame">
          {photo && !direct && <DestinationPhoto {...shared} src={photo.src} sizes="(min-width: 900px) 50vw, 100vw" {...(first && !opened ? SOON : {})} onUnavailable={() => onFail(photo.src)} />}
          {photo && large && <DestinationPhoto {...shared} src={photo.src} sizes="(min-width: 900px) 165vh, 100vw" {...SOON} onUnavailable={() => { if (direct) onFail(photo.src); }} />}
          {!photo && <BihLocator place={trip?.destination} dot={26} />}
        </div>
        <div className={styles.veil} data-part="veil" />
        <div className={styles.shade} data-part="shade" />
      </div>
      <Link href={trip ? budgetPath(trip.tripId) : "/budget"} scroll={false} className={styles.open} data-part="link" onFocus={() => { if (trip && wide) onPoint(trip.tripId); }}>
        <span className={styles.onPhoto} data-part="words">
          <span className={styles.rowName} data-part="row-name"><span data-part="row-title">{trip?.title}</span></span>{" "}
          <span className={styles.state} data-part="row-state">{trip && timing && formatTripState(timing, trip.dayCount, language)}</span>{" "}
          <span className={styles.rowSum} data-part="row-sum">
            <span className={styles.rowSpent}>{keepAmounts(spent)}{showEur && trip && trip.totalKm > 0 && <> <span className={styles.rowEur}>{formatEur(toEur(trip.totalKm), language)}</span></>}{apart && <span className={styles.comma}>,</span>}</span>{" "}
            {rest && <span className={styles.rowRest}>{keepAmounts(rest)}</span>}
          </span>
        </span>
      </Link>
      {photo && <p className={styles.rowCredit} data-part="credit"><PhotoCredit label={labels.photo} credit={photo.credit} /></p>}
    </li>
  );
});

/** Whose budget this is, at the foot of the photo of the trip. */
export function TripName({ trip, failed, language }: Pick<Shared, "failed" | "language"> & { trip: RowTrip | null }) {
  const labels = text[language].trips;
  const photo = photoOf(trip, failed);
  return (
    <div className={styles.who} data-part="who">
      {trip && (
        <>
          <p className={styles.tripName} data-size={titleSize(trip.title)}><Link href={`/trips/${encodeURIComponent(trip.tripId)}`}>{trip.title}</Link></p>
          <p className={styles.when}>{formatTripDates(trip.startDate, trip.endDate, trip.dayCount, language)}, {labels.travelers(trip.travelers)}</p>
          {photo && <p className={styles.credit}><PhotoCredit label={labels.photo} credit={photo.credit} /></p>}
        </>
      )}
    </div>
  );
}
