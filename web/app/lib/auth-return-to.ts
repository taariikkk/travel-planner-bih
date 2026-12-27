/** Whoever comes back looks for their trip; somebody new finds the way to the recommendations there. */
const DEFAULT_RETURN_TO = "/dashboard";

export function getSafeReturnTo(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return DEFAULT_RETURN_TO;
  return value;
}

export function getAuthModeHref(pathname: "/login" | "/register", returnTo: string): string {
  return returnTo === DEFAULT_RETURN_TO ? pathname : `${pathname}?returnTo=${encodeURIComponent(returnTo)}`;
}
