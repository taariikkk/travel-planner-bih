// What the open place on /recommendations says: why it is here, and when and for how long to come.
// No runtime imports here: node's test runner loads this file as it is.
import type { Interest, Season } from "./recommendation-choice";

export type Suits = { readonly season: boolean; readonly budget: boolean; readonly duration: boolean };

export type PlaceCopy = {
  /** What stands before and after the words. */
  readonly together: readonly [string, string];
  readonly alone: (word: string) => readonly [string, string];
  readonly suits: (reasons: readonly (keyof Suits)[]) => string;
  readonly outside: string;
  readonly goodSeason: Record<Season, string>;
  readonly bestTime: (time: string) => string;
  readonly enough: (days: number) => string;
  readonly usualStay: (minDays: number, maxDays: number) => string;
  /** Between the season and the days. */
  readonly joiner: string;
};

export type Lead = { before: string; words: { interest: Interest; word: string }[]; after: string };

export type PlaceFacts = {
  readonly suits: Suits;
  /** In the middle of a sentence, "od juna do septembra"; null when nobody knows. */
  readonly bestTime: string | null;
  readonly stay: { readonly minDays: number; readonly maxDays: number };
};

const capital = (sentence: string) => sentence.charAt(0).toUpperCase() + sentence.slice(1);

/** The first sentence, with the words of the interests apart, so that each can have the colour of its landscape. */
export function leadOf(hits: readonly Interest[], suits: Suits, copy: PlaceCopy, wantWords: Record<Interest, string>): Lead {
  if (hits.length === 0) {
    const reasons = (["season", "budget", "duration"] as const).filter((reason) => suits[reason]);
    return { before: reasons.length > 0 ? copy.suits(reasons) : copy.outside, words: [], after: "" };
  }
  const [before, after] = hits.length === 1 ? copy.alone(wantWords[hits[0]]) : copy.together;
  const words = hits.map((interest, index) => ({ interest, word: index === 0 && before === "" ? capital(wantWords[interest]) : wantWords[interest] }));
  return { before, words, after };
}

/** The second sentence: praise for a trip that fits, and the better time or the usual stay for one that does not. */
export function whyOf({ suits, bestTime, stay }: PlaceFacts, { season, days }: { season: Season; days: number }, copy: PlaceCopy): string {
  const when = suits.season ? copy.goodSeason[season] : bestTime && copy.bestTime(bestTime);
  const howLong = suits.duration ? copy.enough(days) : copy.usualStay(stay.minDays, stay.maxDays);
  return `${capital(when ? when + copy.joiner + howLong : howLong)}.`;
}
