/**
 * Wikimedia Commons serves thumbnails only in a few standard widths; any other width is rate-limited (HTTP 429),
 * so every Commons image on the site is requested in one of these steps.
 */
export const COMMONS_WIDTHS = [120, 250, 330, 500, 960, 1280, 1920, 3840] as const;

// The API of Commons adds tracking parameters to its links ("?utm_source=…"); a thumbnail has none.
const COMMONS_ORIGINAL = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f])\/([0-9a-f]{2})\/([^/?#]+\.(?:jpe?g|png|webp))(?:\?[^#]*)?(?:#.*)?$/i;
/** "#xywh=percent:x,y,width,height" (W3C Media Fragments): the part of a photo that matters. It never leaves the browser. */
const PART = /#xywh=percent:\d{1,3},(\d{1,2}),\d{1,3},(\d{1,2})$/;
/** Where the best part of a landscape usually is: at its horizon, a little above the middle. */
const HORIZON = 0.45;

/** The smallest standard step that is at least `requested`; 3840 above that. */
export function commonsWidth(requested: number): number {
  for (const width of COMMONS_WIDTHS) if (width >= requested) return width;
  return COMMONS_WIDTHS[COMMONS_WIDTHS.length - 1];
}

/** A standard-width thumbnail of a Commons original, or null when the URL is not a thumbable Commons original. */
export function commonsThumbnail(url: string, requested: number): string | null {
  const match = COMMONS_ORIGINAL.exec(url);
  if (!match) return null;
  // The file name stays percent-encoded exactly as in the original URL.
  const [, hash, hashPair, name] = match;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hash}/${hashPair}/${name}/${commonsWidth(requested)}px-${name}`;
}

/** `next/image` loader: Commons originals become standard thumbnails, every other source is used as it is. */
export function commonsLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  return commonsThumbnail(src, width) ?? src;
}

/**
 * A sized copy of a destination photo: a Commons thumbnail, or an Unsplash photo with its `w` parameter set
 * (Unsplash resizes on its CDN; the same steps as Commons keep the browser cache small). Null for any other source.
 */
export function photoThumbnail(url: string, requested: number): string | null {
  const commons = commonsThumbnail(url, requested);
  if (commons) return commons;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "images.unsplash.com") return null;
  parsed.searchParams.set("w", String(commonsWidth(requested)));
  parsed.hash = "";
  return parsed.toString();
}

/** `next/image` loader for destination photos: Commons and Unsplash in a sized copy, anything else as it is. */
export function photoLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  return photoThumbnail(src, width) ?? src;
}

/** The middle of the part that has to be seen when only a strip of the photo is shown, as a share of its height. */
export function photoFocus(url: string): number {
  const [, top, height] = (PART.exec(url) ?? []).map(Number);
  return top + height <= 100 ? (top + height / 2) / 100 : HORIZON;
}
