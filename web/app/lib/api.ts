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

/**
 * `place` describes a saved place and is null for a saved destination. `destination` is that destination, or the closest
 * one the place belongs to. In the answer to saving both are null.
 */
export type SavedPlace = {
  id: string;
  destinationId: string | null;
  placeId: string | null;
  createdAt: string;
  place: TripPlace | null;
  destination: TripDestination | null;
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
  /** How many days people usually stay. */
  stay: { minDays: number; maxDays: number };
  bestSeasons: string[];
  type: string;
  /** Null for destinations without a known location; they get no pin on the map. */
  latitude: number | null;
  longitude: number | null;
  imageUrl: string | null;
  imageAttribution: { author: string; license: string; url: string; licenseUrl?: string | null } | null;
  /** Only curated photos have one, in the language that was asked for. */
  imageAlt: string | null;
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

export type AccommodationType = "hotel" | "guesthouse" | "hostel" | "apartment" | "chalet";

/** One result of GET /api/accommodations. Photo, credit and alt texts are null together. */
export type Accommodation = {
  id: string;
  name: string;
  type: AccommodationType;
  latitude: number;
  longitude: number;
  address: string;
  descriptionBs: string;
  descriptionEn: string;
  /** KM (BAM) for a room for two, one night. `checkedOn` is a "YYYY-MM-DD" date, `sourceUrl` the page with the price. */
  pricePerNight: { minKm: number; maxKm: number; isApproximate: boolean; checkedOn: string; sourceUrl: string };
  contactLink: string | null;
  phone: string | null;
  /** Straight line from the centre of the destination. */
  distanceKm: number | null;
  imageUrl: string | null;
  imageAttribution: { author: string; license: string; url: string; licenseUrl?: string | null } | null;
  imageAltBs: string | null;
  imageAltEn: string | null;
  /** The object on OpenStreetMap. */
  sourceUrl: string | null;
};

export type DestinationSearchResponse = {
  items: DestinationSearchItem[];
  filters: { types: string[]; regions: string[] };
  usedFallback: boolean;
};

export type ImageCredit = { author: string; license: string; url: string; licenseUrl?: string | null };

/** A destination on a trip, in visiting order. Photo and credit come from the destination itself. */
export type TripDestination = {
  id: string;
  slug: string;
  name: string;
  type: string;
  region: string;
  latitude: number | null;
  longitude: number | null;
  imageUrl: string | null;
  imageAttribution: ImageCredit | null;
};

/** One trip of GET /api/trips. Dates are "YYYY-MM-DD", or both null while the traveller has not picked them. */
export type TripSummary = {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  dayCount: number;
  travelers: number;
  destinations: TripDestination[];
  updatedAt: string;
};

export type TripPlace = { id: string; name: string; category: string; latitude: number; longitude: number };

/** What the traveller sets on an item; null leaves it to the app. Only a free item has a `title`. */
export type ItineraryDetails = {
  title: string | null;
  /** "12:30" in requests, "12:30:00" in answers. */
  startTime: string | null;
  durationMinutes: number | null;
  travelMode: "walk" | "drive" | null;
  notes: string | null;
};

/** One stop of a day: a place, or a free item ("Lunch") that has a title and no place. */
export type ItineraryItem = ItineraryDetails & { id: string; order: number; place: TripPlace | null };

/** Where a night of the trip is spent. */
export type TripAccommodation = { id: string; name: string; type: AccommodationType; latitude: number; longitude: number };

/** `accommodation` is where the traveller sleeps after this day, so the next one starts there. */
export type TripDay = { id: string; dayNumber: number; date: string | null; accommodation: TripAccommodation | null; items: ItineraryItem[] };

/** The way from one place of a day to the next, or from or to where a night is spent. Everything after `available` is null when it is false. */
export type RouteLeg = {
  fromId: string;
  toId: string;
  /** What the traveller chose; null when it was left to the distance. */
  requestedMode: "walk" | "drive" | null;
  travelMode: "walk" | "drive";
  available: boolean;
  distanceMeters: number | null;
  durationSeconds: number | null;
  /** Set when the route stops well short of the place. */
  gapMeters: number | null;
  /** [longitude, latitude] pairs. */
  geometry: [number, number][] | null;
};

/** GET /api/trips/{id}/days/{dayNumber}/route. Mapbox does not allow it to be stored: keep it in memory only. */
export type DayRoute = { dayNumber: number; legs: RouteLeg[] };

/** GET /api/trips/{id}, also the answer to creating and updating a trip. */
export type TripDetails = TripSummary & { days: TripDay[]; createdAt: string };

/** The link a trip is shared by; whoever has the token sees the trip. */
export type ShareLink = { token: string; createdAt: string };

/** GET /api/shared/{token}: what a trip shows to whoever has its link. No ids, no notes, no money and no names of people. */
export type SharedTrip = Pick<TripDetails, "title" | "startDate" | "endDate" | "dayCount" | "travelers"> & {
  destinations: Omit<TripDestination, "id" | "type" | "region">[];
  days: {
    dayNumber: number;
    date: string | null;
    accommodation: Omit<TripAccommodation, "id"> | null;
    items: (Pick<ItineraryItem, "title" | "startTime" | "durationMinutes"> & { place: Omit<TripPlace, "id"> | null })[];
  }[];
};

/** Body of POST and PUT /api/trips; the server derives the end date. POST ignores `removePlannedDays`. */
export type TripRequest = {
  title: string;
  startDate: string | null;
  dayCount: number;
  travelers: number;
  destinationIds: string[];
  removePlannedDays: boolean;
};

export type ExpenseCategory = "accommodation" | "food" | "transport" | "activities" | "other";

/** `dayNumber` is null for an expense of the whole trip, such as fuel. */
export type Expense = { id: string; category: ExpenseCategory; amountKm: number; description: string | null; dayNumber: number | null; createdAt: string };

export type CategoryTotal = { category: ExpenseCategory; amountKm: number };

/** One trip of GET /api/budgets. `plannedKm` is null while the trip has no plan; `byCategory` holds all categories. */
export type TripBudgetSummary = Pick<TripSummary, "title" | "startDate" | "endDate" | "dayCount" | "travelers" | "updatedAt"> & {
  tripId: string;
  /** The first one; null while the trip has none. */
  destination: TripDestination | null;
  plannedKm: number | null;
  totalKm: number;
  byCategory: CategoryTotal[];
};

/** GET /api/trips/{id}/budget, also the answer to every change. `expenses` are newest first. */
export type TripBudget = Omit<TripBudgetSummary, "updatedAt"> & { expenses: Expense[] };

/** GET /api/dashboard: the trip that matters now, every trip with its money, and what was saved, newest first. */
export type Dashboard = {
  /** The date in Sarajevo that the answer was put together for. */
  today: string;
  /** Under way, else the nearest upcoming one, else the one without dates that changed last. */
  trip: TripDetails | null;
  daysUntilStart: number | null;
  currentDay: number | null;
  totals: { spentKm: number; plannedKm: number };
  trips: TripBudgetSummary[];
  saved: SavedPlace[];
};

/** Body of POST and PUT for one expense. */
export type ExpenseRequest = Pick<Expense, "category" | "amountKm" | "description" | "dayNumber">;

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
