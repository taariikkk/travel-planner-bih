// Where the place picker gets its places. No runtime imports: node's test runner loads this file as it is.
import type { Place } from "../../destinations/[slug]/types";
import type { SavedPlace, TripPlace } from "../../lib/api";

/** A place the picker offers. Only a destination's own places know how far its centre is. */
export type PickablePlace = TripPlace & { distanceKm?: number | null };

type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(`Places request failed (HTTP ${response.status})`);
  return await response.json() as T;
}

/** Asks the API to import places from OpenStreetMap; true when there may be new ones. A failed import is no error here. */
async function importPlaces(path: string, fetcher: Fetcher): Promise<boolean> {
  try {
    const { status } = await readJson<{ status: string }>(await fetcher(`${path}/places/refresh`, { method: "POST" }));
    return status === "refreshed";
  } catch {
    return false;
  }
}

/**
 * The places of a destination. One nobody has opened yet has none in the database, so they are imported first,
 * as on its own page; that can take a while. Rejects when the places cannot be loaded.
 */
export async function fetchDestinationPlaces(slug: string, fetcher: Fetcher): Promise<Place[]> {
  const path = `/api/destinations/${encodeURIComponent(slug)}`;
  const load = async () => readJson<Place[]>(await fetcher(`${path}/map-places`, { cache: "no-store" }));
  const places = await load();
  return places.length === 0 && await importPlaces(path, fetcher) ? load() : places;
}

/** Every place the traveller has saved, newest first. */
export async function fetchSavedPlaces(fetcher: Fetcher): Promise<TripPlace[]> {
  const saved = await readJson<SavedPlace[]>(await fetcher("/api/saved-places"));
  return saved.flatMap((item) => item.place ?? []);
}

/** Asks for each destination once, so going back to one is instant. A failed or empty answer is asked for again. */
export function rememberPlaces(load: (slug: string) => Promise<PickablePlace[]>): (slug: string) => Promise<PickablePlace[]> {
  const answers = new Map<string, Promise<PickablePlace[]>>();
  return (slug) => {
    const known = answers.get(slug);
    if (known) return known;
    const answer = load(slug);
    answers.set(slug, answer);
    const forget = () => answers.delete(slug);
    answer.then((places) => { if (places.length === 0) forget(); }, forget);
    return answer;
  };
}
