// Where the pickers of the itinerary get their places and stays. No runtime imports: node's test runner loads this file as it is.
import type { Place } from "../../destinations/[slug]/types";
import type { Accommodation, SavedPlace, TripPlace } from "../../lib/api";

/** A place the picker offers. Only a destination's own places know how far its centre is. */
export type PickablePlace = TripPlace & { distanceKm?: number | null };

type Fetcher = (path: string, init?: RequestInit) => Promise<Response>;

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(`Request failed (HTTP ${response.status})`);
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

/** Where the traveller can sleep in a destination. Most have nothing yet, which is an empty list. */
export async function fetchStays(destinationId: string, fetcher: Fetcher, signal?: AbortSignal): Promise<Accommodation[]> {
  return readJson(await fetcher(`/api/accommodations?destinationId=${encodeURIComponent(destinationId)}`, { signal }));
}

/** Asks for each destination once, so going back to one is instant. A failed answer, or one not worth keeping, is asked for again. */
function remember<T>(load: (destination: string) => Promise<T>, worthKeeping: (answer: T) => boolean): (destination: string) => Promise<T> {
  const answers = new Map<string, Promise<T>>();
  return (destination) => {
    const known = answers.get(destination);
    if (known) return known;
    const answer = load(destination);
    answers.set(destination, answer);
    const forget = () => answers.delete(destination);
    answer.then((value) => { if (!worthKeeping(value)) forget(); }, forget);
    return answer;
  };
}

/** Without places a destination may still be waiting for its import. */
export const rememberPlaces = (load: (slug: string) => Promise<PickablePlace[]>) => remember(load, (places) => places.length > 0);

/** Stays are entered by hand, so a destination without them stays that way while the page is open. */
export const rememberStays = (load: (destinationId: string) => Promise<Accommodation[]>) => remember(load, () => true);
