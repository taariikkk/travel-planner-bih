// The page behind a shared link. No runtime imports: node's test runner loads this file as it is.
import type { SharedTrip, TripDetails } from "./api";

/** As much of a trip as a picture of it needs: its words, its bridge and its days. */
export type TripView = Pick<TripDetails, "title" | "startDate" | "endDate" | "dayCount" | "travelers" | "destinations" | "days">;

/**
 * A shared trip as one's own, so the same rules read both. The link gives no ids, so everything is named by where it
 * stands, and what the owner keeps private is as empty as if it had never been written.
 */
export function sharedTripView({ destinations, days, ...facts }: SharedTrip): TripView {
  return {
    ...facts,
    destinations: destinations.map((destination) => ({ ...destination, id: destination.slug, type: "", region: "" })),
    days: days.map(({ dayNumber, date, accommodation, items }) => ({
      id: `day-${dayNumber}`, dayNumber, date,
      accommodation: accommodation && { ...accommodation, id: `stay-${dayNumber}` },
      items: items.map(({ place, ...item }, order) => ({
        ...item, id: `stop-${dayNumber}-${order}`, order, travelMode: null, notes: null,
        place: place && { ...place, id: `place-${dayNumber}-${order}` },
      })),
    })),
  };
}

export const shareUrl = (origin: string, token: string) => `${origin}/share/${token}`;

/** 128 random bits in base64url, as the server makes them (ShareLink.IsToken). */
export const isShareToken = (value: string) => /^[A-Za-z0-9_-]{22}$/.test(value);

/** `gone`: the link was turned off, the trip was deleted, or there never was such a link; the server does not say which. */
export type OpenedLink = { kind: "open"; trip: TripView } | { kind: "gone" | "busy" | "error" };

type Get = (path: string, init: RequestInit) => Promise<Response>;

/** Everything but an abort becomes an answer: only the caller that aborted knows to ignore it. */
export async function openSharedTrip(token: string, get: Get, signal?: AbortSignal): Promise<OpenedLink> {
  if (!isShareToken(token)) return { kind: "gone" };
  try {
    const response = await get(`/api/shared/${token}`, { signal });
    if (response.ok) return { kind: "open", trip: sharedTripView(await response.json() as SharedTrip) };
    return { kind: response.status === 404 ? "gone" : response.status === 429 ? "busy" : "error" };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return { kind: "error" };
  }
}
