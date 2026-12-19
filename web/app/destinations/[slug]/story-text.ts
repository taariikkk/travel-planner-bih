// Text shaping for "O mjestu". No runtime imports here: node's test runner loads this file as it is.

/** A body longer than this is folded behind "Read the full description". */
export const STORY_COLLAPSE_CHARS = 900;
/** Roughly this much of the body stays visible while folded, in whole paragraphs. */
export const STORY_PREVIEW_CHARS = 600;

const LEDE_MAX = 320;
const LEDE_MIN = 40;
/** Words whose trailing dot never ends a sentence; compared in lower case. */
const ABBREVIATIONS = new Set(["npr", "tzv", "sv", "dr", "st", "br", "god", "tj", "itd", "e.g", "i.e", "mt"]);
const SENTENCE_BOUNDARY = /(?<=[.!?])\s+(?=[A-ZČĆŽŠĐ„"])/gu;

/**
 * Splits a description into a lede (shown large) and body paragraphs. A short first paragraph is the lede;
 * a long one gives up its first real sentence; without a safe boundary there is no lede at all.
 */
export function splitLede(text: string): { lede: string; body: string[] } {
  const paragraphs = text.split("\n").map((paragraph) => paragraph.trim()).filter(Boolean);
  if (paragraphs.length === 0) return { lede: "", body: [] };
  const [first, ...rest] = paragraphs;
  if (first.length <= LEDE_MAX) return { lede: first, body: rest };

  for (const match of first.matchAll(SENTENCE_BOUNDARY)) {
    const index = match.index;
    if (index < LEDE_MIN) continue;
    if (index > LEDE_MAX) break;
    const before = first.slice(0, index);
    const word = (/(\S+)[.!?]$/u.exec(before)?.[1] ?? "").replace(/^[^\p{L}]+/u, "");
    if (ABBREVIATIONS.has(word.toLocaleLowerCase("bs")) || /^\p{L}$/u.test(word)) continue;
    return { lede: before, body: [first.slice(index).trim(), ...rest] };
  }
  return { lede: "", body: paragraphs };
}

export type Season = "spring" | "summer" | "autumn" | "winter";
const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];

/** The four seasons in calendar order, marking the destination's best ones. */
export function seasonStates(best: readonly string[] | null | undefined): { season: Season; active: boolean }[] {
  const chosen = new Set(best ?? []);
  return SEASONS.map((season) => ({ season, active: chosen.has(season) }));
}

/** Whole paragraphs from the start of the body that fit roughly within the preview length (always at least one). */
export function previewParagraphs(body: readonly string[], limit = STORY_PREVIEW_CHARS): number {
  let used = 0;
  for (let index = 0; index < body.length; index += 1) {
    used += body[index].length;
    if (used >= limit) return index + 1;
  }
  return body.length;
}

/**
 * How the body folds: the paragraphs shown while folded and the ones behind "Read the full description".
 * It folds only when something is actually hidden, so a faded ending always comes with the button.
 */
export function foldStory(body: readonly string[]): { foldable: boolean; shown: string[]; rest: string[] } {
  const total = body.reduce((sum, paragraph) => sum + paragraph.length, 0);
  const count = total > STORY_COLLAPSE_CHARS ? previewParagraphs(body) : body.length;
  const rest = body.slice(count);
  return { foldable: rest.length > 0, shown: body.slice(0, count), rest };
}
