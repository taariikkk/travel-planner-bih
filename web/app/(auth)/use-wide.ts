import { useSyncExternalStore } from "react";

/** From here on the river stands upright between two banks; below it is a band across the top (same query in auth.module.css). */
export const WIDE = "(min-width: 960px)";

function subscribe(listener: () => void): () => void {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function useWide(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => true);
}
