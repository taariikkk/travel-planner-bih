"use client";

import { Reorder, useDragControls } from "motion/react";
import { type KeyboardEvent, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import { springSnappy } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { PlaceIcon } from "../../destinations/[slug]/place-detail";
import type { ItineraryDetails, ItineraryItem as Item, TripDay } from "../../lib/api";
import { clockOf, type LegMode, moveTo, type StopTimes } from "../../lib/day-schedule";
import { text } from "../../lib/i18n";
import { formatClock, formatDuration, itemName } from "../../lib/itinerary";
import { type Hover, hoverHandlers, useIsHovered } from "./hover";
import { ItemEditor } from "./item-editor";
import { type ItemAction, ItemMenu } from "./item-menu";
import { ItineraryIcon } from "./itinerary-icon";
import { LegRow } from "./leg-row";
import styles from "./itinerary.module.css";

/** Ids of the parts that take the focus after a change, and of the way before the item, which is measured. */
export const itemElementId = (itemId: string, part?: "open" | "menu" | "way" | "mark") => (part ? `item-${itemId}-${part}` : `item-${itemId}`);

type Props = {
  item: Item;
  days: readonly TripDay[];
  dayNumber: number;
  index: number;
  count: number;
  stop: StopTimes;
  /** The height of the way before it while an item is held; null when it is free to change. */
  wayHeight: number | null;
  /** Says how late the traveller is; `stop`, except while an item is held. */
  late: StopTimes;
  held: "pointer" | "keyboard" | null;
  open: boolean;
  hover: Hover;
  /** The map shows it. */
  chosen: boolean;
  /** There is no map on the page: showing the item opens one over it. */
  mapOpens: boolean;
  onShow(): void;
  onOpen(open: boolean): void;
  onEdit(details: ItineraryDetails): void;
  onMode(mode: LegMode): void;
  /** Moves its fixed time to when the traveller can be there. */
  onLater(time: string): void;
  onAction(action: ItemAction): void;
  onDragStart(): void;
  onDrop(): void;
  onItemKey(event: KeyboardEvent<HTMLLIElement>): void;
};

/** One stop of a day. It moves by its grip, by keyboard (Reorder.Board has the arrow keys) and from its menu. */
export function ItineraryItem({
  item, days, dayNumber, index, count, stop, wayHeight, late, held, open, hover, chosen, mapOpens,
  onShow, onOpen, onEdit, onMode, onLater, onAction, onDragStart, onDrop, onItemKey,
}: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const categories = text[language].destinationExtras.categories;
  const controls = useDragControls();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const hovered = useIsHovered(hover, item.id);
  const name = itemName(item);
  const duration = formatDuration(stop.minutes);
  const arrival = stop.arrive === null ? null : clockOf(stop.arrive);
  const later = late.late > 0 && late.arrive !== null ? moveTo(late.arrive) : null;
  const category = item.place ? categories[item.place.category as keyof typeof categories] ?? item.place.category : labels.freeItem;
  const editorId = `${itemElementId(item.id)}-editor`;

  function closeMenu(returnFocus: boolean) {
    if (returnFocus) menuAnchor?.focus({ preventScroll: true });
    setMenuAnchor(null);
  }

  function choose(action: ItemAction) {
    // First back to the button, so a dialog opened from here also returns the focus to it.
    closeMenu(true);
    onAction(action);
  }

  return (
    <Reorder.Item
      value={item.id} id={itemElementId(item.id)} layout="position" transition={springSnappy} className={styles.item}
      data-held={held ?? undefined} data-on={hovered || chosen || undefined} aria-label={labels.item(name, index + 1, count)}
      dragListener={false} dragControls={controls} onDragStart={onDragStart} onDragEnd={onDrop}
      onKeyDown={onItemKey} onBlur={(event) => { if (held === "keyboard" && event.target === event.currentTarget) onDrop(); }}
    >
      <LegRow id={itemElementId(item.id, "way")} name={name} stop={stop} height={wayHeight} onMode={onMode} />
      <div className={styles.stop} {...(item.place && hoverHandlers(hover, item.id))}>
        <p className={styles.when}>
          {arrival && <><span className={tok.visuallyHidden}>{labels.arrival}: </span><span>{arrival.time}</span>{arrival.nextDay && <small>{labels.nextDay}</small>}</>}
        </p>
        {stop.number === null ? <span className={styles.mark} data-free="" aria-hidden="true" /> : (
          <button
            type="button" id={itemElementId(item.id, "mark")} className={styles.mark} aria-label={labels.map.showStop(stop.number, name)}
            {...(mapOpens ? { "aria-haspopup": "dialog" } : { "aria-pressed": chosen })} onClick={onShow}
          >
            {stop.number}
          </button>
        )}
        <div className={styles.copy}>
          <button
            type="button" id={itemElementId(item.id, "open")} className={styles.open} aria-expanded={open} aria-controls={open ? editorId : undefined}
            onClick={() => onOpen(!open)}
          >
            <span className={styles.name}>{name}</span>
            <span className={styles.facts}>
              <span>{item.place ? <PlaceIcon category={item.place.category} size={15} /> : <ItineraryIcon name="free" size={15} />}{category}</span>
              <span>{stop.estimated ? labels.about(duration) : duration}</span>
              {item.startTime && <span className={styles.fixed}><ItineraryIcon name="clock" size={15} />{labels.fixedAt(formatClock(item.startTime))}</span>}
            </span>
          </button>
          {late.late > 0 && (
            <p className={styles.late}>
              <span><ItineraryIcon name="alert" size={17} />{(late.arrive === null ? labels.lateAtLeast : labels.late)(formatDuration(late.late))}</span>
              {later && <button type="button" className={styles.quiet} onClick={() => onLater(later)}>{labels.moveTo(later)}</button>}
            </p>
          )}
          {item.notes && !open && <p className={styles.notes}>{item.notes}</p>}
        </div>
        <div className={styles.tools}>
          {/* Pointer only: the keyboard picks up the item itself, and the menu offers the same moves. */}
          <span className={styles.grip} title={labels.drag} aria-hidden="true" onPointerDown={(event) => { if (event.button === 0) controls.start(event); }}>
            <ItineraryIcon name="grip" size={20} />
          </span>
          <button
            type="button" id={itemElementId(item.id, "menu")} className={styles.more} aria-haspopup="menu" aria-expanded={menuAnchor !== null}
            aria-label={labels.actions(name)} onClick={(event) => { const button = event.currentTarget; setMenuAnchor((current) => (current ? null : button)); }}
          >
            <ItineraryIcon name="more" size={20} />
          </button>
        </div>
        {open && <ItemEditor id={editorId} item={item} onEdit={onEdit} onDone={() => onOpen(false)} />}
        <p className={styles.keyHint} aria-hidden="true">{held === "keyboard" ? labels.heldHint : labels.keyHint}</p>
      </div>
      {menuAnchor && (
        <ItemMenu item={item} days={days} dayNumber={dayNumber} index={index} count={count} anchor={menuAnchor} onAction={choose} onClose={closeMenu} />
      )}
    </Reorder.Item>
  );
}
