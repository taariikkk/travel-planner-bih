import { useEffect, useState } from "react";
import { apiFetch, type DestinationSearchItem, type DestinationSearchResponse } from "../../lib/api";
import { useLanguage } from "../language-provider";

/** Longer queries are rejected by /api/search. */
export const SEARCH_QUERY_MAX = 100;
const DEBOUNCE_MS = 300;

async function search(params: Record<string, string>, signal: AbortSignal): Promise<DestinationSearchItem[]> {
  const response = await apiFetch(`/api/search?${new URLSearchParams(params)}`, { signal });
  if (!response.ok) throw new Error(`Search failed (HTTP ${response.status})`);
  return (await response.json() as DestinationSearchResponse).items;
}

export type DestinationAnswer = { query: string; items: DestinationSearchItem[]; failed: boolean };

/** What the search finds for the words in a field. Null until the answer to exactly these words is here. */
export function useDestinationSearch(query: string, asking: boolean): DestinationAnswer | null {
  const language = useLanguage();
  const [answer, setAnswer] = useState<DestinationAnswer | null>(null);

  useEffect(() => {
    if (!asking) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      search({ q: query, language }, controller.signal)
        .then((items) => ({ query, items, failed: false }), () => ({ query, items: [], failed: true }))
        .then((next) => { if (!controller.signal.aborted) setAnswer(next); });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [asking, language, query]);

  // An answer to older words is as good as none.
  return asking && answer?.query === query ? answer : null;
}

const NONE: readonly DestinationSearchItem[] = [];

/** The destinations we know best, for somebody who has typed nothing yet. Empty until they are here, and when they do not come. */
export function useCuratedDestinations(wanted: boolean): readonly DestinationSearchItem[] {
  const language = useLanguage();
  const [found, setFound] = useState<{ language: string; items: readonly DestinationSearchItem[] } | null>(null);
  const missing = wanted && found?.language !== language;

  useEffect(() => {
    if (!missing) return;
    const controller = new AbortController();
    search({ language }, controller.signal)
      .then((items) => items.filter(({ source }) => source === "manual"), () => NONE)
      .then((items) => { if (!controller.signal.aborted) setFound({ language, items }); });
    return () => controller.abort();
  }, [language, missing]);

  return found?.items ?? NONE;
}
