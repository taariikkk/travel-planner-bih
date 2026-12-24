"use client";

import { Reorder, useDragControls } from "motion/react";
import { type KeyboardEvent, useState } from "react";
import { useLanguage } from "../../components/language-provider";
import { springSnappy } from "../../components/tok/motion-presets";
import { PlaceIcon } from "../../destinations/[slug]/place-detail";
import type { ItineraryDetails, ItineraryItem as Item, TripDay } from "../../lib/api";
import { text } from "../../lib/i18n";
import { defaultDuration, formatClock, formatDuration, itemName } from "../../lib/itinerary";
import { ItemEditor } from "./item-editor";
import { type ItemAction, ItemMenu } from "./item-menu";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./itinerary.module.css";

/** Ids of the parts that take the focus after a change. */
export const itemElementId = (itemId: string, part?: "open" | "menu") => (part ? `item-${itemId}-${part}` : `item-${itemId}`);

type Props = {
  item: Item;
  days: readonly TripDay[];
  dayNumber: number;
  index: number;
  count: number;
  /** Its number among the places of the day; free items have none. */
  number: number | null;
  held: "pointer" | "keyboard" | null;
  open: boolean;
  onOpen(open: boolean): void;
  onEdit(details: ItineraryDetails): void;
  onAction(action: ItemAction): void;
  onDragStart(): void;
  onDrop(): void;
  onItemKey(event: KeyboardEvent<HTMLLIElement>): void;
};

/** One stop of a day. It moves by its grip, by keyboard (Reorder.Board has the arrow keys) and from its menu. */
export function ItineraryItem({ item, days, dayNumber, index, count, number, held, open, onOpen, onEdit, onAction, onDragStart, onDrop, onItemKey }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const categories = text[language].destinationExtras.categories;
  const controls = useDragControls();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const name = itemName(item);
  const duration = formatDuration(item.durationMinutes ?? defaultDuration(item));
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
      data-held={held ?? undefined} aria-label={labels.item(name, index + 1, count)}
      dragListener={false} dragControls={controls} onDragStart={onDragStart} onDragEnd={onDrop}
      onKeyDown={onItemKey} onBlur={(event) => { if (held === "keyboard" && event.target === event.currentTarget) onDrop(); }}
    >
      <div className={styles.stop}>
        <span className={styles.mark} data-free={number === null || undefined} aria-hidden="true">{number}</span>
        <div className={styles.copy}>
          <button
            type="button" id={itemElementId(item.id, "open")} className={styles.open} aria-expanded={open} aria-controls={open ? editorId : undefined}
            onClick={() => onOpen(!open)}
          >
            <span className={styles.name}>{name}</span>
            <span className={styles.facts}>
              <span>{item.place ? <PlaceIcon category={item.place.category} size={15} /> : <ItineraryIcon name="free" size={15} />}{category}</span>
              <span>{item.durationMinutes === null ? labels.about(duration) : duration}</span>
              {item.startTime && <span className={styles.fixed}><ItineraryIcon name="clock" size={15} />{labels.fixedAt(formatClock(item.startTime))}</span>}
            </span>
          </button>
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
