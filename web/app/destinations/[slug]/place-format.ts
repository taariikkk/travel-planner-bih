// Distances for places. No runtime imports here: node's test runner loads this file as it is.
import type { Language } from "../../lib/i18n";
import type { Place } from "./types";

/** "350 m", "1,2 km", "42 km"; empty when the distance is unknown. */
export function formatDistance(km: number | null | undefined, language: Language): string {
  if (typeof km !== "number" || !Number.isFinite(km) || km < 0) return "";
  const metres = Math.max(10, Math.round((km * 1000) / 10) * 10);
  if (metres < 1000) return `${metres} m`;
  const digits = km < 10 ? 1 : 0;
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(km)} km`;
}

/** The place description in the reader's language when there is one, with the language it is written in. */
export function placeDescription(place: Place, language: Language): { text: string; language: Language } | null {
  const metadata = place.metadata;
  if (!metadata) return null;
  const clean = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null);
  const own = clean(language === "en" ? metadata.descriptionEn : metadata.descriptionBs);
  if (own) return { text: own, language };
  const generic = clean(metadata.description);
  if (generic) {
    const written = metadata.descriptionLanguage === "en" || metadata.descriptionLanguage === "bs" ? metadata.descriptionLanguage : language;
    return { text: generic, language: written };
  }
  const other: Language = language === "en" ? "bs" : "en";
  const fallback = clean(other === "en" ? metadata.descriptionEn : metadata.descriptionBs);
  return fallback ? { text: fallback, language: other } : null;
}

/** The middle of an element on the screen, where the explorer opens from. */
export function centreOf(element: Element): { x: number; y: number } {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

/** Centre and radius of the explorer's opening circle: from the click, out to the farthest corner. */
export function irisCircle(origin: { x: number; y: number } | null, width: number, height: number): { x: number; y: number; radius: number } {
  const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));
  const x = origin && Number.isFinite(origin.x) ? clamp(origin.x, width) : width / 2;
  const y = origin && Number.isFinite(origin.y) ? clamp(origin.y, height) : height / 2;
  return { x, y, radius: Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) };
}
