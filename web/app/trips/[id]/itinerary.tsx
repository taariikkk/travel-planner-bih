"use client";

import { motion, MotionConfig, Reorder } from "motion/react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import { springSnappy } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { TripDialog } from "../../components/trips/trip-dialog";
import { apiFetch, type ItineraryItem as Item, type TripDay } from "../../lib/api";
import { formatTripDay, text } from "../../lib/i18n";
import {
  dayItems, type DayLayout, ITINERARY_LIMITS, itemName, layoutOf, moveBetween, neighbourOf, reorderDay, spotOf, syncLayout,
} from "../../lib/itinerary";
import type { ItinerarySnapshot, ItinerarySync } from "../../lib/itinerary-sync";
import type { TripProblem } from "../../lib/trips";
import { dayElementId, DayStrip } from "./day-strip";
import type { ItemAction } from "./item-menu";
import { ItineraryIcon } from "./itinerary-icon";
import { itemElementId, ItineraryItem } from "./itinerary-item";
import { ItineraryNotice } from "./itinerary-notice";
import { PlacePicker } from "./place-picker";
import { fetchDestinationPlaces, rememberPlaces } from "./place-source";
import styles from "./itinerary.module.css";

/** An item in the traveller's hand. Its new order is only on screen until it is let go, then it is one move. */
type Held = { itemId: string; by: "pointer" | "keyboard"; layout: DayLayout[]; moved: boolean };

type Props = { sync: ItinerarySync; snapshot: ItinerarySnapshot };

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
export function Itinerary({ sync, snapshot }: Props) {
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
  const days = dayItems(trip.days, layout);
  const pickerDay = picker && days.find(({ day }) => day.dayNumber === picker.dayNumber);
  const failure = problemText(problem, labels);

  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (next) document.getElementById(next.id)?.focus({ preventScroll: next.still });
  });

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
    hold({ itemId, by, layout: layoutOf(trip.days), moved: false });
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

  function takeBack(undoId: number) {
    const item = sync.undo(undoId);
    if (!item) return;
    focusNext.current = { id: itemElementId(item.id) };
    setAnnouncement(labels.notice.undone(itemName(item)));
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
            {days.map(({ day, items }) => {
              const title = formatTripDay(day.dayNumber, day.date, language);
              const full = items.length >= ITINERARY_LIMITS.itemsPerDay;
              let number = 0;
              return (
                <section
                  key={day.id} id={dayElementId(day.dayNumber)} data-day={day.dayNumber} data-planned={items.length > 0 || undefined}
                  className={styles.day} aria-labelledby={dayElementId(day.dayNumber, "title")}
                >
                  {/* Glides with the items below it when a day above grows or shrinks. */}
                  <motion.div layout="position" transition={springSnappy} className={styles.dayHead}>
                    <h3 id={dayElementId(day.dayNumber, "title")} tabIndex={-1} className={styles.dayTitle}>{title}</h3>
                    <p>{items.length > 0 ? labels.count(items.length) : labels.freeDay}</p>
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
                          number={item.place ? number += 1 : null} held={held?.itemId === item.id ? held.by : null} open={openId === item.id}
                          onOpen={(next) => {
                            // Closing from inside the editor removes the element that has the focus.
                            if (!next) focusNext.current = { id: itemElementId(item.id, "open") };
                            open(next ? item.id : null);
                          }}
                          onEdit={(details) => sync.edit(item.id, details)}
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
