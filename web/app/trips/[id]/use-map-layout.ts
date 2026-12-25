import { useSyncExternalStore } from "react";
import { MAP_LAYOUT_QUERIES, type MapLayout, mapLayout } from "../../lib/trip-map";

function subscribe(listener: () => void): () => void {
  const queries = MAP_LAYOUT_QUERIES.map((query) => window.matchMedia(query));
  for (const query of queries) query.addEventListener("change", listener);
  return () => { for (const query of queries) query.removeEventListener("change", listener); };
}

const read = () => mapLayout((query) => window.matchMedia(query).matches);

/** Where the map stands on this screen; it follows a turned phone and a resized window. */
export function useMapLayout(): MapLayout {
  return useSyncExternalStore(subscribe, read, () => "full");
}
