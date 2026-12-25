"use client";

import { motion, MotionConfig, Reorder } from "motion/react";
import { type KeyboardEvent, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useLanguage } from "../../components/language-provider";
import { springSnappy } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { TripDialog } from "../../components/trips/trip-dialog";
import { apiFetch, type ItineraryItem as Item, type TripDay } from "../../lib/api";
import { type DayRoutes, legOf, type WatchedDay } from "../../lib/day-routes";
import { clockOf, daySchedule, type LegAnswer, type LegMode, type StopTimes, storedMode, summaryOf } from "../../lib/day-schedule";
import { formatTripDay, text } from "../../lib/i18n";
import {
  dayItems, type DayLayout, defaultDuration, distanceBetween, formatDuration, ITINERARY_LIMITS, itemName, layoutOf, moveBetween, neighbourOf, reorderDay, spotOf, syncLayout,
} from "../../lib/itinerary";
import { detailsOf, type ItinerarySnapshot, type ItinerarySync } from "../../lib/itinerary-sync";
import type { TripProblem } from "../../lib/trips";
import { DayStrip } from "./day-strip";
import type { ItemAction } from "./item-menu";
import { ItineraryIcon } from "./itinerary-icon";
import { itemElementId, ItineraryItem } from "./itinerary-item";
import { ItineraryNotice } from "./itinerary-notice";
import { OrderOffer } from "./order-offer";
import { PlacePicker } from "./place-picker";
import { fetchDestinationPlaces, rememberPlaces } from "./place-source";
import { dayElementId, useDaysOnScreen } from "./use-days-on-screen";
import styles from "./itinerary.module.css";

/** An item in the traveller's hand. Its new order is only on screen until it is let go, then it is one move. */
type Held = {
  itemId: string;
  by: "pointer" | "keyboard";
  layout: DayLayout[];
  moved: boolean;
  /**
   * How the plan looked when it was picked up. The list must not move under the hand, so every way keeps its height,
   * and whatever would add or take away a line waits until the item is let go. The times follow the new order.
   */
  before: { ways: ReadonlyMap<string, number>; days: readonly { day: TripDay; stops: readonly StopTimes[] }[] };
};

type Props = { sync: ItinerarySync; snapshot: ItinerarySnapshot; routes: DayRoutes };

const SCHEDULE_TOOLS = { minutesOf: (item: Item) => item.durationMinutes ?? defaultDuration(item), kmBetween: distanceBetween };

/** What the traveller is told about a change that did not go through. Signing in and a deleted trip are the page's. */
function problemText(problem: TripProblem | null, labels: (typeof text)["bs" | "en"]["trips"]["itinerary"]): string | null {
  switch (problem?.kind) {
    case undefined: case "session": case "not-found": return null;
    case "stale-itinerary": return labels.problems.stale;
    case "place-not-found": return labels.problems.placeGone;
    case "item-limit": return labels.dayFull(ITINERARY_LIMITS.itemsPerDay);
    default: return labels.problems.unknown;
  }
}

/** The days of a trip and everything that can be done with their items. */
export function Itinerary({ sync, snapshot, routes }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const titleId = useId();
  const pickerTitleId = useId();
  const { trip, undo, problem, saving } = snapshot;
  const [heldState, setHeldState] = useState<Held | null>(null);
  /** The same, up to date between renders: moving to another day is two calls in a row, and a drop may follow at once. */
  const inHand = useRef<Held | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ dayNumber: number; afterId: string | null } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [loadPlaces] = useState(() => rememberPlaces((slug) => fetchDestinationPlaces(slug, (path, init) => apiFetch(path, init))));
  /** Moving or removing an item drops the focus with its element, so it is put back after the render. */
  const focusNext = useRef<{ id: string; still?: boolean } | null>(null);

  // The item can disappear from under the hand: adding it failed, or the trip was loaded again.
  const held = heldState && spotOf(layoutOf(trip.days), heldState.itemId) ? heldState : null;
  const layout = held ? syncLayout(held.layout, trip.days) : layoutOf(trip.days);
  const onScreen = useDaysOnScreen(trip.days.length);
  const known = useSyncExternalStore(routes.subscribe, routes.getSnapshot, routes.getSnapshot);
  // The order is about to change again, so no route is asked for yet.
  const arranging = held !== null || picker !== null;
  const days = dayItems(trip.days, layout).map(({ day, items }) => ({ day, items, stops: daySchedule(items, (key) => answerFor(day.dayNumber, key), SCHEDULE_TOOLS) }));
  /** Which routes are needed, as text: the effect that asks for them runs only when this changes. */
  const needed = JSON.stringify(days.filter(({ day }) => onScreen.includes(day.dayNumber)).map(({ day, stops }) => ({
    dayNumber: day.dayNumber, signature: stops.flatMap(({ leg }) => leg?.key ?? []).join(" "),
  })));
  const pickerDay = picker && days.find(({ day }) => day.dayNumber === picker.dayNumber);
  const failure = problemText(problem, labels);

  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (next) document.getElementById(next.id)?.focus({ preventScroll: next.still });
  });

  const paused = arranging || saving;
  useEffect(() => { routes.watch(paused ? null : JSON.parse(needed) as WatchedDay[]); }, [needed, paused, routes]);
  useEffect(() => () => routes.stop(), [routes]);

  // What is typed goes out before the page is left or put away.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") sync.release(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      sync.release();
    };
  }, [sync]);

  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);

  /** In a day on screen, a way that was not asked for yet is about to be: it says so from the start. */
  function answerFor(dayNumber: number, key: string): LegAnswer {
    const answer = legOf(known, dayNumber, key);
    return answer === "idle" && onScreen.includes(dayNumber) && !arranging ? "pending" : answer;
  }

  /** The stop whose lateness is shown: while an item is held, as it was before. */
  function lateness(itemId: string, stop: StopTimes): StopTimes {
    return held?.before.days.flatMap(({ stops }) => stops).find(({ id }) => id === itemId) ?? stop;
  }

  function open(itemId: string | null) {
    sync.release();
    setOpenId(itemId);
  }

  function hold(next: Held | null) {
    inHand.current = next;
    setHeldState(next);
  }

  function pickUp(itemId: string, by: Held["by"]) {
    open(null);
    const ways = trip.days.flatMap((day) => day.items).map(({ id }) => [id, document.getElementById(itemElementId(id, "way"))?.getBoundingClientRect().height ?? 0] as const);
    hold({ itemId, by, layout: layoutOf(trip.days), moved: false, before: { ways: new Map(ways), days } });
  }

  function reorder(dayNumber: number, itemIds: string[]) {
    if (inHand.current) hold({ ...inHand.current, moved: true, layout: reorderDay(inHand.current.layout, dayNumber, itemIds) });
  }

  function drop() {
    const dropped = inHand.current;
    if (!dropped) return;
    hold(null);
    const { days: current } = sync.getSnapshot().trip;
    const target = moveBetween(current, syncLayout(dropped.layout, current), dropped.itemId);
    if (target) {
      setAnnouncement("");
      sync.move(dropped.itemId, target.dayNumber, target.position);
    } else if (dropped.by === "keyboard") setAnnouncement(labels.dropped);
  }

  // Runs before Reorder.Item handles the same key: Space picks up and drops, Escape takes the item back.
  function onItemKey(event: KeyboardEvent<HTMLLIElement>, item: Item) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === " " && !event.repeat) {
      if (held?.by === "keyboard") return drop();
      pickUp(item.id, "keyboard");
      setAnnouncement(labels.held(itemName(item)));
    } else if (event.key === "Escape" && held) {
      hold(null);
      setAnnouncement(labels.returned);
    }
  }

  /** The focus stays in the day when an item leaves it. */
  function focusBeside(itemId: string, day: TripDay, items: readonly Item[]) {
    const neighbour = neighbourOf(items.map((item) => item.id), itemId);
    focusNext.current = { id: neighbour ? itemElementId(neighbour) : dayElementId(day.dayNumber, "add") };
  }

  function act(action: ItemAction, item: Item, day: TripDay, items: readonly Item[]) {
    const index = items.indexOf(item);
    setAnnouncement("");
    if (action.kind === "edit") {
      focusNext.current = { id: itemElementId(item.id, "open") };
      open(item.id);
    } else if (action.kind === "add-after") {
      setPicker({ dayNumber: day.dayNumber, afterId: item.id });
    } else if (action.kind === "up" || action.kind === "down") {
      focusNext.current = { id: itemElementId(item.id, "menu") };
      sync.move(item.id, day.dayNumber, index + (action.kind === "up" ? -1 : 1));
    } else if (action.kind === "to-day") {
      focusBeside(item.id, day, items);
      sync.move(item.id, action.dayNumber, trip.days.find((other) => other.dayNumber === action.dayNumber)?.items.length ?? 0);
    } else {
      focusBeside(item.id, day, items);
      sync.remove(item.id);
    }
  }

  function travelBy(item: Item, mode: LegMode, automatic: LegMode) {
    const travelMode = storedMode(mode, automatic);
    if (travelMode === item.travelMode) return;
    sync.edit(item.id, { ...detailsOf(item), travelMode });
    sync.release();
  }

  /** The editor closes too: it keeps its own copy of the time. */
  function moveFixedTime(item: Item, startTime: string) {
    open(null);
    focusNext.current = { id: itemElementId(item.id, "open"), still: true };
    sync.edit(item.id, { ...detailsOf(item), startTime });
    sync.release();
  }

  // Asking again takes the button away.
  function retryRoute(dayNumber: number) {
    focusNext.current = { id: dayElementId(dayNumber, "title"), still: true };
    routes.retry(dayNumber);
  }

  function takeBack(undoId: number) {
    const undone = sync.undo(undoId);
    if (!undone) return;
    if (undone.kind === "order") {
      focusNext.current = { id: dayElementId(undone.dayNumber, "title"), still: true };
      setAnnouncement(labels.notice.orderUndone);
    } else {
      focusNext.current = { id: itemElementId(undone.item.id) };
      setAnnouncement(labels.notice.undone(itemName(undone.item)));
    }
  }

  // The offer goes away with the button that has the focus.
  function applyOrder(dayNumber: number, itemIds: string[]) {
    open(null);
    setAnnouncement("");
    focusNext.current = { id: dayElementId(dayNumber, "title"), still: true };
    sync.reorder(dayNumber, itemIds);
  }

  // Closing a message takes the focused button with it. The page stays where it is.
  function dismissUndo() {
    if (undo) focusNext.current = { id: dayElementId(undo.fromDay, "title"), still: true };
    sync.dismissUndo();
  }

  function dismissProblem() {
    focusNext.current = { id: titleId, still: true };
    sync.dismissProblem();
  }

  const spot = held?.by === "keyboard" && held.moved ? spotOf(layout, held.itemId) : null;
  const heldItem = spot && days[spot.dayNumber - 1]?.items[spot.position];
  const spoken = heldItem ? labels.heldAt(itemName(heldItem), spot.dayNumber, spot.position + 1, days[spot.dayNumber - 1].items.length) : announcement;

  return (
    <MotionConfig reducedMotion="user">
      <section className={styles.itinerary} aria-labelledby={titleId} data-dragging={held?.by === "pointer" || undefined}>
        <div className={styles.side}>
          <h2 id={titleId} tabIndex={-1} className={styles.title}>{text[language].trips.details.days}</h2>
          <DayStrip days={trip.days} />
        </div>
        <div className={styles.days}>
          <Reorder.Board<string> canMove={(_, __, target) => target.length < ITINERARY_LIMITS.itemsPerDay}>
            {days.map(({ day, items, stops }) => {
              const title = formatTripDay(day.dayNumber, day.date, language);
              const full = items.length >= ITINERARY_LIMITS.itemsPerDay;
              const settled = held?.before.days.find((before) => before.day.dayNumber === day.dayNumber)?.stops ?? stops;
              return (
                <section
                  key={day.id} id={dayElementId(day.dayNumber)} data-day={day.dayNumber} data-planned={items.length > 0 || undefined}
                  className={styles.day} aria-labelledby={dayElementId(day.dayNumber, "title")}
                >
                  {/* Glides with the items below it when a day above grows or shrinks. */}
                  <motion.div layout="position" transition={springSnappy} className={styles.dayHead}>
                    <h3 id={dayElementId(day.dayNumber, "title")} tabIndex={-1} className={styles.dayTitle}>{title}</h3>
                    <p>{items.length > 0 ? labels.count(items.length) : labels.freeDay}</p>
                    {items.length > 0 && settled.length > 0 && <DaySummary stops={settled} onRetry={() => retryRoute(day.dayNumber)} />}
                  </motion.div>
                  <div className={styles.stops}>
                    <Reorder.Group
                      as="ol" axis="y" aria-label={labels.planFor(title)} className={styles.items} data-empty={items.length === 0 || undefined}
                      values={items.map((item) => item.id)}
                      onReorder={(itemIds) => reorder(day.dayNumber, itemIds)}
                    >
                      {items.map((item, index) => (
                        <ItineraryItem
                          key={item.id} item={item} days={trip.days} dayNumber={day.dayNumber} index={index} count={items.length}
                          stop={stops[index]} wayHeight={held?.before.ways.get(item.id) ?? null}
                          late={lateness(item.id, stops[index])}
                          held={held?.itemId === item.id ? held.by : null} open={openId === item.id}
                          onOpen={(next) => {
                            // Closing from inside the editor removes the element that has the focus.
                            if (!next) focusNext.current = { id: itemElementId(item.id, "open") };
                            open(next ? item.id : null);
                          }}
                          onEdit={(details) => sync.edit(item.id, details)}
                          onMode={(mode) => { const leg = stops[index].leg; if (leg) travelBy(item, mode, leg.automatic); }}
                          onLater={(time) => moveFixedTime(item, time)}
                          onAction={(action) => act(action, item, day, items)}
                          onDragStart={() => pickUp(item.id, "pointer")} onDrop={drop} onItemKey={(event) => onItemKey(event, item)}
                        />
                      ))}
                    </Reorder.Group>
                    {items.length === 0 && <p className={styles.emptyDay}>{labels.emptyDay}</p>}
                  </div>
                  <motion.div layout="position" transition={springSnappy} className={styles.dayFoot}>
                    <button
                      type="button" id={dayElementId(day.dayNumber, "add")} className={styles.add} aria-haspopup="dialog" aria-disabled={full || undefined}
                      onClick={() => { if (full) return; setAnnouncement(""); setPicker({ dayNumber: day.dayNumber, afterId: null }); }}
                    >
                      <span className={styles.addMark}><ItineraryIcon name="plus" size={16} /></span>
                      {items.length > 0 ? labels.add : labels.addFirst}
                    </button>
                    {full && <p className={styles.full}>{labels.dayFull(ITINERARY_LIMITS.itemsPerDay)}</p>}
                    {day.items.length > 2 && <OrderOffer items={day.items} onApply={(itemIds) => applyOrder(day.dayNumber, itemIds)} />}
                    {settled.some(({ leg }) => leg?.metres) && <RouteNote />}
                  </motion.div>
                </section>
              );
            })}
          </Reorder.Board>
        </div>
        <p role="status" className={tok.visuallyHidden}>{spoken}</p>
      </section>
      <ItineraryNotice undo={undo} problem={failure} onUndo={takeBack} onDismissUndo={dismissUndo} onDismissProblem={dismissProblem} />
      <TripDialog variant="panel" open={Boolean(pickerDay)} onClose={() => setPicker(null)} labelledBy={pickerTitleId}>
        {picker && <PlacePicker trip={trip} dayNumber={picker.dayNumber} afterId={picker.afterId} titleId={pickerTitleId} problem={failure} sync={sync} loadPlaces={loadPlaces} />}
      </TripDialog>
    </MotionConfig>
  );
}

/** When the day ends and how much of it goes to travel. */
function DaySummary({ stops, onRetry }: { stops: readonly StopTimes[]; onRetry(): void }) {
  const labels = text[useLanguage()].trips.itinerary;
  const { end, travelMinutes } = summaryOf(stops);
  const clock = end === null ? null : clockOf(end);
  return (
    <>
      <p>{clock ? labels.ends(clock.time, clock.nextDay) : labels.endUnknown}</p>
      {travelMinutes !== null && travelMinutes > 0 && <p>{labels.travel(formatDuration(travelMinutes))}</p>}
      {stops.some(({ leg }) => leg?.state === "down") && (
        <p className={styles.retry}>{labels.leg.failed} <button type="button" className={styles.quiet} onClick={onRetry}>{labels.leg.retry}</button></p>
      )}
    </>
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
