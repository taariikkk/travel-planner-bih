import { useCallback, useMemo, useState } from "react";
import type { DestinationSearchItem } from "../lib/api";
import type { DateChoice } from "../lib/calendar";

/** What the search needs to know about a destination; a saved one has the same. */
export type SearchTarget = Pick<DestinationSearchItem, "id" | "slug" | "name" | "type" | "region" | "latitude" | "longitude">;
export type SearchPanel = "list" | "calendar";

/**
 * Where to and when. It lives with the page and not with the field, because the field moves: above the trip, below it on
 * the way, and beside the map when there is no trip yet.
 */
export function useTripSearch() {
  const [words, setWords] = useState("");
  const [where, setWhere] = useState<SearchTarget | null>(null);
  const [when, setWhen] = useState<DateChoice>(null);
  const [panel, setPanel] = useState<SearchPanel | null>(null);

  const write = useCallback((next: string) => {
    setWords(next);
    setWhere(null);
    setPanel("list");
  }, []);
  /** Closes only the panel that is named: the calendar may already have taken the place of the list. */
  const hide = useCallback((closing: SearchPanel) => setPanel((open) => (open === closing ? null : open)), []);

  return useMemo(() => ({
    words, where, when, panel, write, setWhen, show: setPanel, hide,
    /** After the place come the dates, unless they are there already. */
    choose(target: SearchTarget) {
      setWords(target.name);
      setWhere(target);
      setPanel(when === null ? "calendar" : null);
    },
    /** Somebody is in the middle of it, so it must stay where it is. */
    used: words !== "" || when !== null || panel !== null,
  }), [hide, panel, when, where, words, write]);
}

export type TripSearchState = ReturnType<typeof useTripSearch>;
