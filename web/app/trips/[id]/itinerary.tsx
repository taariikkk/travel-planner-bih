"use client";

import { MotionConfig, Reorder, useReducedMotion } from "motion/react";
import { type KeyboardEvent, type ReactNode, useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { useLanguage } from "../../components/language-provider";
import tok from "../../components/tok/tok.module.css";
import { TripDialog } from "../../components/trips/trip-dialog";
import { apiFetch, type ItineraryItem as Item, type TripDay } from "../../lib/api";
import { type DayRoutes, legOf, type WatchedDay } from "../../lib/day-routes";
import { type DaySchedule, daySchedule, type LegAnswer, type LegMode, legsOf, type StopTimes, storedMode } from "../../lib/day-schedule";
import { text } from "../../lib/i18n";
import {
  dayItems, type DayLayout, dayOfHash, defaultDuration, distanceBetween, ITINERARY_LIMITS, itemName, layoutOf, moveBetween, neighbourOf, reorderDay, spotOf, syncLayout,
} from "../../lib/itinerary";
import { detailsOf, type ItinerarySnapshot, type ItinerarySync } from "../../lib/itinerary-sync";
import { type Night, nightsAround } from "../../lib/trip-nights";
import type { TripProblem } from "../../lib/trips";
import { DayPlan } from "./day-plan";
import { DayStrip } from "./day-strip";
import type { ItemAction } from "./item-menu";
import { itemElementId, ItineraryItem } from "./itinerary-item";
import { ItineraryNotice } from "./itinerary-notice";
import { mapElementId, MapPanel } from "./map-panel";
import { PlacePicker } from "./place-picker";
import { fetchDestinationPlaces, fetchStays, rememberPlaces, rememberStays } from "./place-source";
import { StayPicker } from "./stay-picker";
import { useDayLight } from "./use-day-light";
import { dayElementId, useDaysOnScreen } from "./use-days-on-screen";
import { useTripMap } from "./use-trip-map";
import styles from "./itinerary.module.css";

/** A day with the hotels it lies between and its times. */
type PlannedDay = { day: TripDay; nights: ReturnType<typeof nightsAround>; schedule: DaySchedule };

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
  before: { ways: ReadonlyMap<string, number>; days: readonly PlannedDay[] };
};

type Props = {
  /** What stands above the days: the name of the trip and its facts. In here, so the map can start beside it. */
  intro: ReactNode;
  mapToken: string | null;
  sync: ItinerarySync;
  snapshot: ItinerarySnapshot;
  routes: DayRoutes;
};

/** An item closer to the top of the screen is under the header and the days, and one this close to the foot is cut off. */
const REVEAL_BELOW = 140;
const REVEAL_ABOVE = 24;

const SCHEDULE_TOOLS = { minutesOf: (item: Item) => item.durationMinutes ?? defaultDuration(item), kmBetween: distanceBetween };

/** What the traveller is told about a change that did not go through. Signing in and a deleted trip are the page's. */
function problemText(problem: TripProblem | null, labels: (typeof text)["bs" | "en"]["trips"]["itinerary"]): string | null {
  switch (problem?.kind) {
    case undefined: case "session": case "not-found": return null;
    case "stale-itinerary": return labels.problems.stale;
    case "place-not-found": return labels.problems.placeGone;
    case "accommodation-not-found": return labels.problems.stayGone;
    case "item-limit": return labels.dayFull(ITINERARY_LIMITS.itemsPerDay);
    default: return labels.problems.unknown;
  }
}

/** The days of a trip, everything that can be done with their items, and the map that follows them. */
export function Itinerary({ intro, mapToken, sync, snapshot, routes }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const reduce = useReducedMotion();
  const titleId = useId();
  const pickerTitleId = useId();
  const stayTitleId = useId();
  const { trip, undo, problem, saving } = snapshot;
  const [heldState, setHeldState] = useState<Held | null>(null);
  /** The same, up to date between renders: moving to another day is two calls in a row, and a drop may follow at once. */
  const inHand = useRef<Held | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ dayNumber: number; afterId: string | null } | null>(null);
  /** The day whose night is being chosen. */
  const [stayFor, setStayFor] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [loadPlaces] = useState(() => rememberPlaces((slug) => fetchDestinationPlaces(slug, (path, init) => apiFetch(path, init))));
  const [loadStays] = useState(() => rememberStays((destinationId) => fetchStays(destinationId, (path, init) => apiFetch(path, init))));
  /** Moving or removing an item drops the focus with its element, so it is put back after the render. */
  const focusNext = useRef<{ id: string; still?: boolean } | null>(null);

  // The item can disappear from under the hand: adding it failed, or the trip was loaded again.
  const held = heldState && spotOf(layoutOf(trip.days), heldState.itemId) ? heldState : null;
  const layout = held ? syncLayout(held.layout, trip.days) : layoutOf(trip.days);
  const map = useTripMap(trip.days, { held: held !== null, onClosed: comeBack });
  const daysOnScreen = useDaysOnScreen(trip.days.length);
  const lights = useDayLight(trip, daysOnScreen);
  const hasWeather = [...lights.values()].some(({ weather }) => weather);
  /** The day of the map is needed too, wherever the list is. */
  const onScreen = map.shown ? [...daysOnScreen, map.dayNumber] : daysOnScreen;
  const known = useSyncExternalStore(routes.subscribe, routes.getSnapshot, routes.getSnapshot);
  // The trip can get shorter in another tab while a picker is open; without its day the picker is closed.
  const pickerDay = trip.days.find(({ dayNumber }) => dayNumber === picker?.dayNumber);
  const stayDay = trip.days.find(({ dayNumber }) => dayNumber === stayFor);
  // The order is about to change again, so no route is asked for yet.
  const arranging = held !== null || pickerDay !== undefined || stayDay !== undefined;
  const days = dayItems(trip.days, layout).map(({ day, items }) => {
    const nights = nightsAround(trip.days, day.dayNumber);
    return { day, items, nights, schedule: daySchedule(items, (key) => answerFor(day.dayNumber, key), SCHEDULE_TOOLS, nights) };
  });
  /** Which routes are needed, as text: the effect that asks for them runs only when this changes. */
  const needed = JSON.stringify(days.filter(({ day }) => onScreen.includes(day.dayNumber)).map(({ day, schedule }) => ({
    dayNumber: day.dayNumber, signature: legsOf(schedule).map(({ key }) => key).join(" "),
  })));
  // While an item is held the map keeps still, as the list does: it shows the day as it was before.
  const mapped = (held?.before.days ?? days).find(({ day }) => day.dayNumber === map.dayNumber) ?? days[0];
  const mapOpens = map.layout === "full" || map.layout === "low";
  const failure = problemText(problem, labels);

  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (next) document.getElementById(next.id)?.focus({ preventScroll: next.still });
  });

  // A link can lead to one day of the trip. The browser looked for it before the trip was loaded.
  const arrive = useEffectEvent(() => {
    const dayNumber = dayOfHash(window.location.hash, trip.days.length);
    if (dayNumber !== null) showDay(dayNumber, "auto");
  });
  useEffect(() => arrive(), []);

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
    return held?.before.days.flatMap(({ schedule }) => schedule.stops).find(({ id }) => id === itemId) ?? stop;
  }

  function showDay(dayNumber: number, behavior: ScrollBehavior = reduce ? "auto" : "smooth") {
    document.getElementById(dayElementId(dayNumber))?.scrollIntoView({ behavior, block: "start" });
    document.getElementById(dayElementId(dayNumber, "title"))?.focus({ preventScroll: true });
    map.showDay(dayNumber);
  }

  /** Brings an item that was chosen on the map into view. One that can be seen already stays where it is. */
  function reveal(itemId: string, behavior: ScrollBehavior) {
    const item = document.getElementById(itemElementId(itemId));
    const covered = document.getElementById(mapElementId("dock"))?.getBoundingClientRect().top ?? window.innerHeight;
    const box = item?.getBoundingClientRect();
    if (box && (box.top < REVEAL_BELOW || box.bottom > covered - REVEAL_ABOVE)) item?.scrollIntoView({ behavior, block: "center" });
  }

  /** After the map over the whole screen the list goes on from the stop and the day it was left on. */
  function comeBack({ dayNumber, itemId, moved }: { dayNumber: number; itemId: string | null; moved: boolean }) {
    // First the page has to be free to scroll again, and to be where the browser puts it after "back".
    requestAnimationFrame(() => {
      if (itemId !== null) reveal(itemId, "auto");
      else if (moved) document.getElementById(dayElementId(dayNumber))?.scrollIntoView({ block: "start" });
      const next = itemId === null ? mapElementId(map.layout === "dock" ? "expand" : "open") : itemElementId(itemId, "mark");
      document.getElementById(next)?.focus({ preventScroll: true });
    });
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
    } else if (action.kind === "show") {
      map.show(item.id, day.dayNumber, false);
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
    } else if (undone.kind === "nights") {
      focusNext.current = { id: dayElementId(undone.fromDay, "night") };
      setAnnouncement(labels.notice.nightsUndone);
    } else {
      focusNext.current = { id: itemElementId(undone.item.id) };
      setAnnouncement(labels.notice.undone(itemName(undone.item)));
    }
  }

  function chooseStay(dayNumber: number, nights: Night[]) {
    setAnnouncement("");
    sync.setNights(nights);
    setStayFor(null);
    // The button that opened the dialog may have given way to the hotel, or the other way round.
    focusNext.current = { id: dayElementId(dayNumber, "night") };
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
      <div
        className={styles.itinerary} data-dragging={held?.by === "pointer" || undefined}
        data-map={map.layout === "side" ? "side" : !map.hasPlaces ? undefined : map.stands ? "dock" : "button"}
      >
        <div className={styles.plan}>
          {intro}
          <section aria-labelledby={titleId}>
            <h2 id={titleId} tabIndex={-1} className={tok.visuallyHidden}>{text[language].trips.details.days}</h2>
            <DayStrip days={trip.days} active={map.reading.active} onChoose={(dayNumber) => showDay(dayNumber)} />
            <div className={styles.days}>
              <Reorder.Board<string> canMove={(_, __, target) => target.length < ITINERARY_LIMITS.itemsPerDay}>
                {days.map(({ day, items, nights, schedule }) => (
                  <DayPlan
                    key={day.id} day={day} items={items} nights={nights}
                    schedule={held?.before.days.find((before) => before.day.dayNumber === day.dayNumber)?.schedule ?? schedule}
                    light={lights.get(day.dayNumber)} credit={hasWeather && day.dayNumber === trip.days.length} chosenId={map.focus?.id ?? null} hover={map.hover}
                    mapOpens={mapOpens} onShow={(stopId) => map.show(stopId, day.dayNumber, true)}
                    onChooseStay={() => { open(null); setAnnouncement(""); setStayFor(day.dayNumber); }}
                    onRetry={() => retryRoute(day.dayNumber)}
                    onReorder={(itemIds) => reorder(day.dayNumber, itemIds)}
                    onAdd={() => { setAnnouncement(""); setPicker({ dayNumber: day.dayNumber, afterId: null }); }}
                    onShorten={(itemIds) => applyOrder(day.dayNumber, itemIds)}
                  >
                    {items.map((item, index) => (
                      <ItineraryItem
                        key={item.id} item={item} days={trip.days} dayNumber={day.dayNumber} index={index} count={items.length}
                        stop={schedule.stops[index]} wayHeight={held?.before.ways.get(item.id) ?? null}
                        late={lateness(item.id, schedule.stops[index])}
                        held={held?.itemId === item.id ? held.by : null} open={openId === item.id}
                        hover={map.hover} chosen={map.focus?.id === item.id} mapOpens={mapOpens}
                        onShow={() => map.show(item.id, day.dayNumber, true)}
                        onOpen={(next) => {
                          // Closing from inside the editor removes the element that has the focus.
                          if (!next) focusNext.current = { id: itemElementId(item.id, "open") };
                          open(next ? item.id : null);
                        }}
                        onEdit={(details) => sync.edit(item.id, details)}
                        onMode={(mode) => { const { leg } = schedule.stops[index]; if (leg) travelBy(item, mode, leg.automatic); }}
                        onLater={(time) => moveFixedTime(item, time)}
                        onAction={(action) => act(action, item, day, items)}
                        onDragStart={() => pickUp(item.id, "pointer")} onDrop={drop} onItemKey={(event) => onItemKey(event, item)}
                      />
                    ))}
                  </DayPlan>
                ))}
              </Reorder.Board>
            </div>
            <p role="status" className={tok.visuallyHidden}>{spoken}</p>
          </section>
        </div>
        <div className={styles.mapSlot}>
          <MapPanel
            map={map} token={mapToken} trip={trip} day={mapped.day} nights={mapped.nights} schedule={mapped.schedule} routes={known} dragging={held?.by === "pointer"}
            onChoose={(itemId) => { if (map.stands) reveal(itemId, reduce ? "auto" : "smooth"); }}
            onFocusNext={(id) => { focusNext.current = { id, still: true }; }}
          />
        </div>
      </div>
      <ItineraryNotice undo={undo} problem={failure} onUndo={takeBack} onDismissUndo={dismissUndo} onDismissProblem={dismissProblem} />
      <TripDialog variant="panel" open={Boolean(pickerDay)} onClose={() => setPicker(null)} labelledBy={pickerTitleId}>
        {picker && <PlacePicker trip={trip} dayNumber={picker.dayNumber} afterId={picker.afterId} titleId={pickerTitleId} problem={failure} sync={sync} loadPlaces={loadPlaces} />}
      </TripDialog>
      <TripDialog variant="panel" open={Boolean(stayDay)} onClose={() => setStayFor(null)} labelledBy={stayTitleId}>
        {stayDay && (
          <StayPicker trip={trip} dayNumber={stayDay.dayNumber} titleId={stayTitleId} loadStays={loadStays} onChoose={(nights) => chooseStay(stayDay.dayNumber, nights)} />
        )}
      </TripDialog>
    </MotionConfig>
  );
}
