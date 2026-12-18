// Pure helpers for the step-by-step preferences on /recommendations.
// No relative imports here: node's test runner loads this file as it is.

export const PREFERENCE_STEPS = ["interests", "budget", "days", "season"] as const;
export type PreferenceStep = (typeof PREFERENCE_STEPS)[number];

export const MIN_DAYS = 1;
export const MAX_DAYS = 14;
export const DEFAULT_DAYS = 3;

export type Preferences = { interests: readonly string[]; budgetTier: string; travelDays: number; season: string };

type Options = readonly (readonly [value: string, label: string])[];

export type SummaryCopy = {
  interestOptions: Options;
  budgets: Options;
  seasons: Options;
  noInterests: string;
  budgetLabel: (label: string) => string;
  daysLabel: (count: number) => string;
};

/** Interests named in a summary chip before the rest are counted. */
const SHOWN_INTERESTS = 2;

/** A whole number of days the API accepts; anything unreadable falls back to the default. */
export function clampDays(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DAYS;
  return Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(value)));
}

/** Where a trip length sits along the slider, from 0 (one day) to 1 (two weeks). */
export function dayFraction(days: number): number {
  return (clampDays(days) - MIN_DAYS) / (MAX_DAYS - MIN_DAYS);
}

const labelOf = (options: Options, value: string) => options.find(([option]) => option === value)?.[1] ?? value;

/** One chip per step, so a click on a chip can reopen that step. */
export function summarizePreferences(preferences: Preferences, copy: SummaryCopy): { step: PreferenceStep; label: string }[] {
  const interests = copy.interestOptions.filter(([value]) => preferences.interests.includes(value)).map(([, label]) => label);
  const shown = interests.slice(0, SHOWN_INTERESTS).join(", ");
  const rest = interests.length - SHOWN_INTERESTS;
  return [
    { step: "interests", label: interests.length === 0 ? copy.noInterests : rest > 0 ? `${shown} +${rest}` : shown },
    { step: "budget", label: copy.budgetLabel(labelOf(copy.budgets, preferences.budgetTier)) },
    { step: "days", label: copy.daysLabel(clampDays(preferences.travelDays)) },
    { step: "season", label: labelOf(copy.seasons, preferences.season) },
  ];
}

type Located = { id: string; latitude: number | null; longitude: number | null };
type Point = readonly [number, number];

/** Map pins for the recommendations that have a location; rank is the place in the list, from 1. */
export function mapPins<T extends Located>(
  recommendations: readonly T[],
  project: (latitude: number | null, longitude: number | null) => Point | null,
): { id: string; rank: number; point: Point }[] {
  return recommendations.flatMap((recommendation, index) => {
    const point = project(recommendation.latitude, recommendation.longitude);
    return point ? [{ id: recommendation.id, rank: index + 1, point }] : [];
  });
}
