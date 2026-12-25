"use client";

import { motion } from "motion/react";
import { type CSSProperties, type KeyboardEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../../components/language-provider";
import { easeOutExpo } from "../../components/tok/motion-presets";
import { directionsUrl } from "../../destinations/[slug]/place-links";
import type { ItineraryItem, TripDay } from "../../lib/api";
import { formatTripDay, text } from "../../lib/i18n";
import { ITINERARY_LIMITS, itemName } from "../../lib/itinerary";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./item-menu.module.css";

export type ItemAction =
  | { kind: "edit" | "show" | "add-after" | "up" | "down" | "remove" }
  | { kind: "to-day"; dayNumber: number };

type Props = {
  item: ItineraryItem;
  days: readonly TripDay[];
  dayNumber: number;
  index: number;
  count: number;
  /** The button that opened the menu. */
  anchor: HTMLElement;
  onAction(action: ItemAction): void;
  onClose(returnFocus: boolean): void;
};

const GAP = 6;
const EDGE = 12;
/** The tallest the menu gets; it opens upward when there is no such room below. */
const ROOM = 424;

/** Where the menu opens beside its button. Phones ignore this: there it is a sheet at the bottom (CSS). */
function placeBeside(anchor: HTMLElement): CSSProperties {
  const box = anchor.getBoundingClientRect();
  const below = window.innerHeight - box.bottom;
  const upward = below < ROOM && box.top > below;
  return {
    "--menu-right": `${Math.max(EDGE, document.documentElement.clientWidth - box.right)}px`,
    "--menu-top": upward ? "auto" : `${box.bottom + GAP}px`,
    "--menu-bottom": upward ? `${window.innerHeight - box.top + GAP}px` : "auto",
    "--menu-room": `${(upward ? box.top : below) - GAP - EDGE}px`,
  } as CSSProperties;
}

/** Everything a dragged item can do and more, without dragging. Lives in <body>: a moving item would carry it along. */
export function ItemMenu({ item, days, dayNumber, index, count, anchor, onAction, onClose }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const menuRef = useRef<HTMLDivElement>(null);
  const [position] = useState(() => placeBeside(anchor));
  const [choosingDay, setChoosingDay] = useState(false);
  const name = itemName(item);
  const full = count >= ITINERARY_LIMITS.itemsPerDay;

  const options = () => [...menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []];

  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [choosingDay]);

  const onOutsidePress = useEffectEvent((event: PointerEvent) => {
    const target = event.target as Node;
    if (!menuRef.current?.contains(target) && !anchor.contains(target)) onClose(false);
  });
  const onPageScroll = useEffectEvent(() => onClose(false));

  useEffect(() => {
    const press = (event: PointerEvent) => onOutsidePress(event);
    const scroll = () => onPageScroll();
    document.addEventListener("pointerdown", press);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", press);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    // React events climb through the portal: the item below must not take these keys as its own.
    event.stopPropagation();
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      return onClose(true);
    }
    // A link does not answer to the space bar by itself, a menu item does.
    if (event.key === " " && document.activeElement instanceof HTMLAnchorElement) {
      event.preventDefault();
      return document.activeElement.click();
    }
    const list = options();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const target = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    list[(target + list.length) % list.length]?.focus();
  }

  /** An action that is not possible now stays in reach of the arrow keys and says so. */
  const option = (action: ItemAction, disabled = false) => ({
    type: "button" as const,
    role: "menuitem",
    tabIndex: -1,
    className: styles.option,
    "aria-disabled": disabled || undefined,
    onClick: () => { if (!disabled) onAction(action); },
  });

  return createPortal(
    <>
      <div className={styles.shade} aria-hidden="true" />
      <motion.div
        ref={menuRef} role="menu" aria-label={labels.actions(name)} className={styles.menu} style={position} onKeyDown={onKeyDown}
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: easeOutExpo }}
      >
        <p className={styles.title} aria-hidden="true">{choosingDay ? labels.menu.toDay : name}</p>
        {choosingDay ? (
          <>
            {days.filter((day) => day.dayNumber !== dayNumber).map((day) => {
              const noRoom = day.items.length >= ITINERARY_LIMITS.itemsPerDay;
              return (
                <button key={day.id} {...option({ kind: "to-day", dayNumber: day.dayNumber }, noRoom)}>
                  {formatTripDay(day.dayNumber, day.date, language)}{noRoom && <span className={styles.aside}>{labels.menu.full}</span>}
                </button>
              );
            })}
            <button type="button" role="menuitem" tabIndex={-1} className={`${styles.option} ${styles.last}`} onClick={() => setChoosingDay(false)}>
              <ItineraryIcon name="back" />{labels.menu.back}
            </button>
          </>
        ) : (
          <>
            <button {...option({ kind: "edit" })}>{labels.menu.edit}</button>
            {item.place && <button {...option({ kind: "show" })}>{labels.map.show}</button>}
            <button {...option({ kind: "add-after" }, full)}>{labels.menu.addAfter}</button>
            <div className={styles.pair} role="none">
              <button {...option({ kind: "up" }, index === 0)} aria-label={labels.menu.upLabel}><ItineraryIcon name="up" />{labels.menu.up}</button>
              <button {...option({ kind: "down" }, index === count - 1)} aria-label={labels.menu.downLabel}><ItineraryIcon name="down" />{labels.menu.down}</button>
            </div>
            {days.length > 1 && (
              <button type="button" role="menuitem" tabIndex={-1} className={styles.option} onClick={() => setChoosingDay(true)}>{labels.menu.toDay}</button>
            )}
            {item.place && (
              <a
                role="menuitem" tabIndex={-1} className={styles.option} href={directionsUrl(item.place.latitude, item.place.longitude)}
                target="_blank" rel="noopener noreferrer" onClick={() => onClose(true)}
              >
                {labels.menu.directions}
              </a>
            )}
            <button {...option({ kind: "remove" })} className={`${styles.option} ${styles.last}`}>{labels.menu.remove}</button>
          </>
        )}
      </motion.div>
    </>,
    document.body,
  );
}
