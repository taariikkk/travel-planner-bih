export type PhotoCredit = { author: string; license: string; url: string };
export type CreditedPhoto = { src: string; credit: PhotoCredit };

/** A photo is shown only with its full credit: author, license and an http(s) link to the source. */
export function creditedPhoto(src: string | null | undefined, credit: Partial<PhotoCredit> | null | undefined): CreditedPhoto | null {
  const author = credit?.author?.trim();
  const license = credit?.license?.trim();
  const url = credit?.url?.trim();
  if (!src?.trim() || !author || !license || !url || !/^https?:\/\//i.test(url)) return null;
  return { src, credit: { author, license, url } };
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);

/** The credit as HTML for Mapbox's attribution control; author and license come from Wikimedia, so all of it is escaped. */
export function creditHtml(label: string, credit: PhotoCredit): string {
  return `<a href="${escapeHtml(credit.url)}" target="_blank" rel="noreferrer">${escapeHtml(label)}: ${escapeHtml(credit.author)}, ${escapeHtml(credit.license)}</a>`;
}
