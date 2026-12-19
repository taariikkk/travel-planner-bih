// Links built from OpenStreetMap values. OSM text is user-edited, so nothing here
// trusts it: only http(s) websites and digit-only phone numbers become links.
// No runtime imports: node's test runner loads this file as it is.

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** The first website as an http(s) URL; bare hosts ("www.x.ba") get https. Anything else is null. */
export function safeExternalUrl(value: string | null | undefined): string | null {
  // OSM separates several values with ";".
  const first = (value ?? "").split(";")[0].trim();
  if (!first) return null;
  const candidate = SCHEME.test(first) ? first : `https://${first}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".")) return null;
  return url.href;
}

/** "example.ba" for "https://www.example.ba/menu". */
export function websiteLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

/** "tel:+38733123456" from the first number in the value; null without at least 6 digits. */
export function telHref(value: string | null | undefined): string | null {
  const first = (value ?? "").split(/[;,]/)[0];
  const match = first.match(/\+?\d[\d\s().\-/]*/);
  if (!match) return null;
  const digits = match[0].replace(/\D/g, "");
  if (digits.length < 6) return null;
  return `tel:${match[0].startsWith("+") ? "+" : ""}${digits}`;
}

const coordinate = (value: number) => String(Number(value.toFixed(6)));

/** Google Maps directions to a point. */
export function directionsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${coordinate(latitude)},${coordinate(longitude)}`;
}

const PRICE_DOTS: Record<string, 1 | 2 | 3> = { budget: 1, standard: 2, premium: 3 };

/** Price level as 0–3 dots; unknown levels show none. */
export function priceDots(level: string | null | undefined): 0 | 1 | 2 | 3 {
  return (level && PRICE_DOTS[level.toLowerCase()]) || 0;
}
