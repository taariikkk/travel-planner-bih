"use client";

import { createContext, type Dispatch, type ReactNode, type SetStateAction, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { type Accommodation, apiFetch } from "../../lib/api";
import { filterStays, type StayFilter, type StaySort, sortStays } from "../../lib/accommodations";

type Load = { status: "loading" | "ready" | "error"; all: readonly Accommodation[] };
type StaysContextValue = Load & {
  /** After the filter, in the chosen order. */
  shown: readonly Accommodation[];
  filter: StayFilter;
  setFilter: Dispatch<SetStateAction<StayFilter>>;
  sort: StaySort;
  setSort(sort: StaySort): void;
  /** Loads the list the first time anything needs it. */
  load(): void;
  retry(): void;
};

const StaysContext = createContext<StaysContextValue | null>(null);

/** The accommodation of one destination: loaded once, filtered the same way in the section and on the map. */
export function StaysProvider({ destinationId, children }: { destinationId: string; children: ReactNode }) {
  /** Counts the requests; nothing is asked for until the section or the map comes up. */
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Load>({ status: "loading", all: [] });
  const [filter, setFilter] = useState<StayFilter>({ type: "all", limitKm: null });
  const [sort, setSort] = useState<StaySort>("distance");

  useEffect(() => {
    if (attempt === 0) return;
    const controller = new AbortController();
    apiFetch(`/api/accommodations?destinationId=${encodeURIComponent(destinationId)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Accommodation request failed (HTTP ${response.status})`);
        const all: Accommodation[] = await response.json();
        setState({ status: "ready", all });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error", all: [] });
      });
    return () => controller.abort();
  }, [attempt, destinationId]);

  const load = useCallback(() => setAttempt((current) => current || 1), []);
  const retry = useCallback(() => {
    setState({ status: "loading", all: [] });
    setAttempt((current) => current + 1);
  }, []);
  const shown = useMemo(() => sortStays(filterStays(state.all, filter), sort), [filter, sort, state.all]);

  return <StaysContext value={{ ...state, shown, filter, setFilter, sort, setSort, load, retry }}>{children}</StaysContext>;
}

export function useStays(): StaysContextValue {
  const value = useContext(StaysContext);
  if (!value) throw new Error("useStays must be used inside StaysProvider");
  return value;
}
