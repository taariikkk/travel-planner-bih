import type { Destination } from "./types";
import type { Language } from "../../lib/i18n";

/** Finished phrases for the arrival; null when the fact is unknown. */
export type ArrivalFacts = { elevation: string | null; population: string | null; distance: string | null };

/** The arrival phrases from i18n (text[language].destinationPage.arrival); passed in so node tests can load this file. */
export type ArrivalPhrases = {
  elevation(value: string): string;
  population(value: string, count: number): string;
  distance(value: string): string;
};

export function arrivalFacts(
  destination: Pick<Destination, "population" | "elevationMeters" | "distanceFromSarajevoKm">,
  language: Language,
  phrases: ArrivalPhrases,
): ArrivalFacts {
  // "always": Bosnian would otherwise leave four-digit numbers ungrouped (1271 instead of 1.271).
  const whole = new Intl.NumberFormat(language, { maximumFractionDigits: 0, useGrouping: "always" });
  const tenth = new Intl.NumberFormat(language, { maximumFractionDigits: 1, useGrouping: "always" });
  const { population, elevationMeters, distanceFromSarajevoKm: distance } = destination;
  return {
    elevation: elevationMeters != null ? phrases.elevation(whole.format(elevationMeters)) : null,
    population: population != null ? phrases.population(whole.format(population), population) : null,
    distance: distance != null ? phrases.distance((distance < 10 ? tenth : whole).format(distance)) : null,
  };
}
