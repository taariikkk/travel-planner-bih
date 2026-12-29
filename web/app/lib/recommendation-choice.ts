// What the traveller picks on /recommendations: the rules, the address that keeps it and the request made of it.
// No runtime imports here: node's test runner loads this file as it is.

/** In the order of the landscapes on the page, from the mountain to the sea. The values are the tags of the API. */
export const INTERESTS = ["planina", "priroda", "avantura", "rijeka", "historija", "kultura", "hrana", "vino", "more"] as const;
export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export const BUDGETS = ["budget", "standard", "premium"] as const;

export type Interest = (typeof INTERESTS)[number];
export type Season = (typeof SEASONS)[number];
export type Budget = (typeof BUDGETS)[number];

export type Choice = { readonly interests: readonly Interest[]; readonly days: number; readonly season: Season; readonly budget: Budget };

export const MIN_DAYS = 1;
export const MAX_DAYS = 14;

export const START_CHOICE: Choice = { interests: [], days: 3, season: "summer", budget: "standard" };

/** A whole number of days the API accepts; anything unreadable falls back to the start. */
export function clampDays(value: number): number {
  if (!Number.isFinite(value)) return START_CHOICE.days;
  return Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(value)));
}

const inOrder = (chosen: ReadonlySet<string>) => INTERESTS.filter((interest) => chosen.has(interest));

export function toggleInterest(picked: readonly Interest[], interest: Interest): Interest[] {
  const chosen = new Set<string>(picked);
  if (!chosen.delete(interest)) chosen.add(interest);
  return inOrder(chosen);
}

/** The interests of a profile this page knows. A profile may hold others. */
export function savedInterests(preferences: readonly string[]): Interest[] {
  return inOrder(new Set(preferences.map((preference) => preference.trim().toLowerCase())));
}

const known = <T extends string>(options: readonly T[], value: string | null, otherwise: T): T => options.find((option) => option === value) ?? otherwise;

/** The choice an address stands for. Whatever cannot be read is as it is at the start. */
export function readChoice(params: { get(name: string): string | null }): Choice {
  const days = params.get("days")?.trim();
  return {
    interests: savedInterests(params.get("interests")?.split(",") ?? []),
    days: days ? clampDays(Number(days)) : START_CHOICE.days,
    season: known(SEASONS, params.get("season"), START_CHOICE.season),
    budget: known(BUDGETS, params.get("budget"), START_CHOICE.budget),
  };
}

/** The slug of the place that was open, for the way back from its page. */
export function readPlace(params: { get(name: string): string | null }): string | null {
  const place = params.get("place") ?? "";
  return /^[a-z0-9-]+$/.test(place) ? place : null;
}

/** The other way round: "?interests=rijeka,vino&days=5", or nothing at the start. `place` is a place that was opened there. */
export function choiceQuery({ interests, days, season, budget }: Choice, place: string | null = null): string {
  const parts = [
    interests.length > 0 && `interests=${interests.join(",")}`,
    days !== START_CHOICE.days && `days=${days}`,
    season !== START_CHOICE.season && `season=${season}`,
    budget !== START_CHOICE.budget && `budget=${budget}`,
    place && interests.length > 0 && `place=${place}`,
  ].filter(Boolean);
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

export type RecommendationRequest = { budgetTier: Budget; travelDays: number; season: Season; language: string; interests: readonly Interest[] };

/** The interests always go with the request, so trying them out never changes the profile. */
export function recommendationRequest({ interests, days, season, budget }: Choice, language: string): RecommendationRequest {
  return { budgetTier: budget, travelDays: days, season, language, interests };
}
