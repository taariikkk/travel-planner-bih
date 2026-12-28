export type NavigationKey =
  | "how"
  | "publicExplore"
  | "explore"
  | "login"
  | "register"
  | "dashboard"
  | "recommendations"
  | "trips"
  | "budget"
  | "settings";

export type NavigationItem = {
  key: NavigationKey;
  href: string;
};

const publicNavigation: readonly NavigationItem[] = [
  { key: "how", href: "/#kako-funkcionise" },
  { key: "publicExplore", href: "/explore" },
  { key: "login", href: "/login" },
  { key: "register", href: "/register" },
];

const appNavigation: readonly NavigationItem[] = [
  { key: "dashboard", href: "/dashboard" },
  { key: "explore", href: "/explore" },
  { key: "recommendations", href: "/recommendations" },
  { key: "trips", href: "/trips" },
  { key: "budget", href: "/budget" },
];

/** Pages that live in the account menu beside the avatar rather than in the bar itself. */
const accountNavigation: readonly NavigationItem[] = [
  { key: "settings", href: "/settings" },
];

export function getNavigationItems(isAuthenticated: boolean): NavigationItem[] {
  return [...(isAuthenticated ? appNavigation : publicNavigation)];
}

export function getAccountItems(): NavigationItem[] {
  return [...accountNavigation];
}

export function isProtectedPath(pathname: string): boolean {
  return ["/dashboard", "/recommendations", "/trips", "/budget", "/settings"]
    .some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Routes already moved to the night "Tok" design; add a route here when it is redesigned. */
const nightRoutes = ["/", "/explore", "/recommendations", "/login", "/register", "/settings", "/dashboard", "/trips", "/budget"];
/** A single destination page, e.g. /destinations/mostar. */
const destinationRoute = /^\/destinations\/[^/]+$/;
/** A single trip page, e.g. /trips/{id}. */
const tripRoute = /^\/trips\/[^/]+$/;
/** The budget of a single trip, e.g. /trips/{id}/budget. */
const tripBudgetRoute = /^\/trips\/[^/]+\/budget$/;
/** A trip behind a shared link, e.g. /share/{token}. Anybody may open it. */
const sharedTripRoute = /^\/share\/[^/]+$/;

export function isNightRoute(pathname: string): boolean {
  return nightRoutes.includes(pathname) || [destinationRoute, tripRoute, tripBudgetRoute, sharedTripRoute].some((route) => route.test(pathname));
}

/** Login and register fill the whole screen; they carry the brand and the language switch themselves. */
const bareRoutes = ["/login", "/register"];

export function hasSiteHeader(pathname: string): boolean {
  return !bareRoutes.includes(pathname);
}

/** Whether a navigation link points at the current page; destination pages belong to explore, a trip's budget to the budgets. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/explore") return pathname === href || pathname.startsWith("/destinations/");
  if (tripBudgetRoute.test(pathname)) return href === "/budget";
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}
