export type UserProfile = {
  id: string;
  email: string;
  displayName: string;
  preferences: string[];
};

export type AuthResponse = {
  accessToken: string;
  expiresAt: string;
  user: UserProfile;
};

export type SavedPlace = {
  id: string;
  destinationId: string | null;
  placeId: string | null;
  createdAt: string;
};

export type Recommendation = {
  id: string;
  slug: string;
  name: string;
  region: string;
  description: string;
  bestTimeToVisit: string;
  tags: string[];
  score: number;
  reasons: RecommendationReasons;
  type: string;
  /** Null for destinations without a known location; they get no pin on the map. */
  latitude: number | null;
  longitude: number | null;
  imageUrl: string | null;
  imageAttribution: { author: string; license: string; url: string; licenseUrl?: string | null } | null;
  descriptionAttribution: { license: string; url: string } | null;
  /** Curated best months (1 = January); empty when only seasons are known. */
  bestMonths?: number[] | null;
};

export type RecommendationReasons = {
  matchingTags: string[];
  matchesSeason: boolean;
  matchesBudget: boolean;
  matchesDuration: boolean;
};

/** One result of GET /api/search. Coordinates are null for records without a known location. */
export type DestinationSearchItem = {
  id: string;
  slug: string;
  name: string;
  type: string;
  region: string;
  description: string;
  source: string;
  imageUrl: string | null;
  imageAttribution: { author: string; license: string; url: string } | null;
  descriptionAttribution: { license: string; url: string } | null;
  latitude: number | null;
  longitude: number | null;
};

/** One result of GET /api/destinations/{slug}/nearby, closest first. Photo and credit are null together. */
export type NearbyDestination = {
  id: string;
  slug: string;
  name: string;
  type: string;
  region: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  imageUrl: string | null;
  imageAttribution: { author: string; license: string; url: string; licenseUrl?: string | null } | null;
};

export type DestinationSearchResponse = {
  items: DestinationSearchItem[];
  filters: { types: string[]; regions: string[] };
  usedFallback: boolean;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5138";

// Not `async`: an async wrapper subscribes to fetch's promise one microtask late,
// so an abort in the same task (React Strict Mode's effect cleanup) rejects it
// with no handler yet, and Firefox reports "Uncaught (in promise) AbortError".
export function apiFetch(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  return fetch(`${apiUrl}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
}

export function getErrorMessage(response: Response, fallback: string): Promise<string> {
  return response.json().then((body: { message?: string }) => body.message ?? fallback).catch(() => fallback);
}
