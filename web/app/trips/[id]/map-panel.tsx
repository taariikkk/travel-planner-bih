"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import tok from "../../components/tok/tok.module.css";
import type { TripDay, TripDetails } from "../../lib/api";
import type { DayRoutesSnapshot } from "../../lib/day-routes";
import type { StopTimes } from "../../lib/day-schedule";
import { text } from "../../lib/i18n";
import { inertOutside } from "../../lib/inert-outside";
import { distanceBetween, isPlaced, itemName } from "../../lib/itinerary";
import { lockPageScroll } from "../../lib/scroll-lock";
import { mapFrame, type MapStop, nextInGroup, type PinGroup, routeFeatures } from "../../lib/trip-map";
import { DayStrip } from "./day-strip";
import { ItineraryIcon } from "./itinerary-icon";
import { MapCard } from "./map-card";
import { type MapControls, TripMap } from "./trip-map";
import { TripOutline } from "./trip-outline";
import type { TripMapState } from "./use-trip-map";
import styles from "./map-panel.module.css";

/** Ids of the docked map and of the parts that take the focus when it opens, closes or is put away. */
export const mapElementId = (part: "dock" | "open" | "expand") => `trip-map-${part}`;

type Props = {
  map: TripMapState;
  /** Mapbox's public token. */
  token: string | null;
  trip: TripDetails;
  /** The day of the map with its times; while an item is held, as it was before. */
  day: TripDay;
  times: readonly StopTimes[];
  routes: DayRoutesSnapshot;
  /** A finger or the mouse holds an item: a docked map makes room for it. */
  dragging: boolean;
  /** A stop was chosen on the map. */
  onChoose(itemId: string): void;
  /** A button leaves with the map or comes with it; the focus goes to the one that takes its place. */
  onFocusNext(elementId: string): void;
};

/** The same value for as long as its content is the same, so the map is only touched when there is something new on it. */
function useStable<T>(value: T): T {
  const content = JSON.stringify(value);
  return useMemo(() => JSON.parse(content) as T, [content]);
}

/** Where a day without places is: around the destinations of the trip, or else around its other days. */
function pointsOf({ destinations, days }: TripDetails) {
  const known = destinations.filter(isPlaced);
  return known.length > 0 ? known : days.flatMap(({ items }) => items.flatMap(({ place }) => place ?? []));
}

/**
 * The map of the trip in its frame. It is one element for every screen: beside the list, docked under it, or over the
 * whole page. Turning a tablet moves it with CSS, and Mapbox never loads it again.
 */
export function MapPanel({ map, token, trip, day, times, routes, dragging, onChoose, onFocusNext }: Props) {
  const labels = text[useLanguage()].trips.itinerary.map;
  const frameRef = useRef<HTMLElement>(null);
  const controls = useRef<MapControls>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);
  /** The frame the traveller moved the map away from. */
  const [left, setLeft] = useState<string | null>(null);
  /** What was last chosen here and not in the list. */
  const [led, setLed] = useState<string | null>(null);
  const { covers, focus, hover, shown, view } = map;
  const focusId = focus?.id ?? null;
  const choiceOf = (itemId: string | null) => `${day.dayNumber} ${itemId}`;

  // A phone loads the map when it is first opened, and from then on keeps it.
  if (shown && !mounted) setMounted(true);

  const numbers = new Map(times.map((stop) => [stop.id, stop.number]));
  const stops = useStable(day.items.flatMap((item): MapStop[] => {
    const number = numbers.get(item.id);
    return item.place && number ? [{ id: item.id, number, name: itemName(item), latitude: item.place.latitude, longitude: item.place.longitude }] : [];
  }));
  const ways = useStable(times);
  const lines = useMemo(() => routeFeatures(stops, ways, (key) => routes.legs.get(key)), [routes, stops, ways]);
  const { bounds, maxZoom } = mapFrame(stops, focus, stops.length > 0 ? [] : pointsOf(trip), distanceBetween);
  const key = JSON.stringify([view, day.dayNumber, focusId, bounds]);
  const moved = left === key;

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => { if (event.key === "Escape") map.close(); });

  useEffect(() => {
    const frame = frameRef.current;
    if (!covers || !frame) return;
    const reopen = inertOutside(frame);
    const unlock = lockPageScroll(document.documentElement, window.innerWidth);
    frame.focus({ preventScroll: true });
    // On the document: a pin can disappear together with the focus, and the key must still work.
    const onKey = (event: KeyboardEvent) => onKeyDown(event);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      reopen();
      unlock();
    };
  }, [covers]);

  function choose(itemId: string | null, group: readonly string[] | null = null) {
    setLed(choiceOf(itemId));
    map.choose(itemId === null ? null : { id: itemId, group });
    if (itemId !== null) onChoose(itemId);
  }

  function pick(group: PinGroup) {
    choose(nextInGroup(group, focusId), group.ids.length > 1 && !group.samePlace ? group.ids : null);
  }

  // The button leaves with what it takes back, so the one beside it gets the focus.
  function wholeDay() {
    closer.current?.focus({ preventScroll: true });
    setLeft(null);
    if (focus) choose(null);
    else controls.current?.fit();
  }

  function zoom(direction: 1 | -1) {
    setLeft(key);
    controls.current?.zoom(direction);
  }

  if (!map.hasPlaces) {
    if (view !== "side") return null;
    return <div className={styles.frame} data-view="side"><TripOutline destinations={trip.destinations}>{labels.empty(day.dayNumber)}</TripOutline></div>;
  }

  return (
    <>
      {mounted && (
        <section
          ref={frameRef} id={view === "dock" && shown ? mapElementId("dock") : undefined} className={styles.frame} data-view={view} data-away={!shown || (view === "dock" && dragging) || undefined}
          aria-label={labels.region(day.dayNumber)} {...(covers && { role: "dialog", "aria-modal": true, tabIndex: -1 })}
        >
          {covers && (
            <div className={styles.top}>
              <DayStrip inMap days={trip.days} active={day.dayNumber} onChoose={map.showDay} />
              <button type="button" className={styles.tool} aria-label={labels.close} onClick={map.close}><ItineraryIcon name="close" /></button>
            </div>
          )}
          <div className={styles.area}>
            <TripMap
              ref={controls} token={token} label={labels.region(day.dayNumber)} view={view} shown={shown} stops={stops} lines={lines} frame={{ key, bounds, maxZoom }}
              focusId={focusId} hover={hover} moved={moved} onMoved={() => setLeft(key)} onPick={pick}
            />
            <div className={styles.tools}>
              {(focus || moved) && stops.length > 0 && <button type="button" className={styles.pill} onClick={wholeDay}>{labels.wholeDay}</button>}
              <button ref={closer} type="button" className={styles.tool} aria-label={labels.zoomIn} onClick={() => zoom(1)}><ItineraryIcon name="plus" /></button>
              <button type="button" className={styles.tool} aria-label={labels.zoomOut} onClick={() => zoom(-1)}><ItineraryIcon name="minus" /></button>
              {view === "dock" && (
                <>
                  <button type="button" id={mapElementId("expand")} className={styles.tool} aria-label={labels.expand} aria-haspopup="dialog" onClick={map.expand}><ItineraryIcon name="expand" /></button>
                  <button type="button" className={styles.tool} aria-label={labels.hide} onClick={() => { map.hide(); onFocusNext(mapElementId("open")); }}><ItineraryIcon name="down" /></button>
                </>
              )}
            </div>
          </div>
          <MapCard day={day} stops={stops} times={ways} kinds={new Set(lines.features.map(({ properties }) => properties.kind))} focusId={focusId} spoken={covers || led === choiceOf(focusId)} onFocus={choose} />
        </section>
      )}
      {!shown && (
        <div className={styles.open} data-away={dragging || undefined}>
          <button
            type="button" id={mapElementId("open")} className={tok.primary} aria-haspopup={map.layout === "dock" ? undefined : "dialog"}
            onClick={() => { map.open(); if (map.layout === "dock") onFocusNext(mapElementId("expand")); }}
          >
            <span className={tok.buttonLabel}>{labels.open}</span>
            <span className={tok.buttonIcon}><ItineraryIcon name="map" /></span>
          </button>
        </div>
      )}
    </>
  );
}
