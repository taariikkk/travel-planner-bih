import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { TripDay } from "../../lib/api";
import { createBackEntry } from "../../lib/back-entry";
import { type MapFocus, type MapLayout, mapStops } from "../../lib/trip-map";
import { nightsAround } from "../../lib/trip-nights";
import { createHover } from "./hover";
import { useDayBeingRead } from "./use-day-being-read";
import { useMapLayout } from "./use-map-layout";

type Options = {
  /** While an item is held the map stays on its day. */
  held: boolean;
  /** The map over the whole screen was closed on this day and stop. `moved`: on another day than it was opened on. */
  onClosed(left: { dayNumber: number; itemId: string | null; moved: boolean }): void;
};

export type TripMapState = ReturnType<typeof useTripMap>;

/** Which day and which stop the map shows and where it stands. The list and the map lead each other through this. */
export function useTripMap(days: readonly TripDay[], { held, onClosed }: Options) {
  const layout = useMapLayout();
  const [hover] = useState(createHover);
  /** Over the whole screen. */
  const [opened, setOpened] = useState(false);
  /** Put away by the traveller, which only the docked one can be. */
  const [hidden, setHidden] = useState(false);
  const [chosen, setChosen] = useState<MapFocus | null>(null);
  const openedOn = useRef(1);
  const backEntry = useRef<ReturnType<typeof createBackEntry> | null>(null);

  const hasPlaces = days.some((day) => day.accommodation || day.items.some((item) => item.place));
  const covers = opened && layout !== "side" && hasPlaces;
  /** On the page together with the list. */
  const stands = layout === "side" || (layout === "dock" && !hidden);
  const reading = useDayBeingRead(days.length, { watching: !covers, settling: !held });
  const dayNumber = reading.settled;
  const day = days[dayNumber - 1];
  // The choice ends with the day, or when its item or its hotel leaves the day.
  const focus = chosen && day && mapStops(day, nightsAround(days, dayNumber)).some(({ id }) => id === chosen.id) ? chosen : null;
  if (chosen && !focus) setChosen(null);

  const closed = useEffectEvent(() => {
    setOpened(false);
    // The list is still where it was left, which is not always the day of the map.
    reading.choose(dayNumber);
    if (!stands) setChosen(null);
    onClosed({ dayNumber, itemId: focus?.id ?? null, moved: dayNumber !== openedOn.current });
  });

  useEffect(() => {
    const entry = createBackEntry(window.history, window, () => closed());
    backEntry.current = entry;
    return () => entry.dispose();
  }, []);

  function close() {
    backEntry.current?.close();
  }

  // Turned on its side the tablet has room for the map beside the list.
  useEffect(() => {
    if (opened && !covers) backEntry.current?.close();
  }, [covers, opened]);

  /** Over the whole screen, and on an upright tablet that put it away first back in its dock. */
  function open(onDay: number, expand = layout !== "dock") {
    setHidden(false);
    reading.choose(onDay);
    if (!expand) return;
    openedOn.current = onDay;
    backEntry.current?.open();
    setOpened(true);
  }

  return {
    layout, hover, reading, dayNumber, focus, hasPlaces, covers, stands,
    view: (covers && layout === "dock" ? "full" : layout) satisfies MapLayout,
    /** In sight. Beside the list also without places: then the outline of the country stands there. */
    shown: hasPlaces && (stands || covers),
    close,
    /** The day that is being read. */
    open: () => open(reading.active),
    expand: () => open(dayNumber, true),
    hide: () => setHidden(true),
    showDay: (next: number) => reading.choose(next),

    /** From the map. */
    choose(next: MapFocus | null) {
      reading.choose(dayNumber);
      setChosen(next);
    },

    /** From the list. With `toggle` the stop that is already chosen gives way to the whole day again. */
    show(itemId: string, itemDay: number, toggle: boolean) {
      setChosen(toggle && stands && focus?.id === itemId ? null : { id: itemId, group: null });
      if (stands) reading.choose(itemDay);
      else open(itemDay);
    },
  };
}
