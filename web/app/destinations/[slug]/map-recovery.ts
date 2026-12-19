export type MapMode = "night" | "satellite";

export const MAP_STYLES: Record<MapMode, string> = {
  night: "mapbox://styles/mapbox/standard",
  satellite: "mapbox://styles/mapbox/standard-satellite",
};

// Mapbox Standard `basemap` import config. Every key is a documented Standard
// (or Standard Satellite) config property; Satellite has no `theme`,
// `show3dObjects` or colour overrides. The colours are a starting point that is
// tuned visually.
export const MAP_BASEMAP: Record<MapMode, Record<string, string | boolean>> = {
  night: {
    lightPreset: "night",
    theme: "faded",
    show3dObjects: false,
    showPointOfInterestLabels: false,
    showTransitLabels: false,
    showPedestrianRoads: false,
    colorWater: "#16403a",
  },
  satellite: {
    showPointOfInterestLabels: false,
    showTransitLabels: false,
  },
};

// GL JS errors do not expose rate-limit response headers, so use a conservative
// 60-second cooldown, matching Mapbox's documented rate-limit window.
export const COOLDOWN_MS = 60_000;

// "0:42" for the satellite and busy-map countdowns; partial seconds round up so
// the countdown never shows 0:00 while the cooldown is still running.
export function formatCountdown(ms: number): string {
  const seconds = Number.isFinite(ms) && ms > 0 ? Math.ceil(ms / 1000) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export type MapRecoveryState = { mode: MapMode; satelliteRetryAt: number | null; blockedUntil: number | null };

export function mapHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("status" in error)) return undefined;
  return typeof error.status === "number" ? error.status : undefined;
}

// Which style a 429 belongs to. GL JS errors carry the request URL; satellite
// imagery and the satellite style are the only resources with "satellite" in it,
// so a late imagery 429 after switching back to night is not blamed on night.
// Everything else belongs to the style being shown. The URL is only inspected,
// never logged (it carries the access token).
export function rateLimitedMode(error: unknown, shown: MapMode): MapMode {
  const url = error && typeof error === "object" && "url" in error && typeof error.url === "string" ? error.url : "";
  return /satellite/i.test(url) ? "satellite" : shown;
}

// Shared across map mounts and client-side navigation. Nothing retries on its
// own: a satellite 429 quietly returns to the night map, a night 429 blocks the
// map until the person asks again after the cooldown.
export function createMapRecovery(now: () => number = Date.now) {
  const initial: MapRecoveryState = { mode: "night", satelliteRetryAt: null, blockedUntil: null };
  let current = initial;
  const listeners = new Set<() => void>();
  const publish = (next: MapRecoveryState) => {
    current = next;
    for (const listener of listeners) listener();
  };
  const waitMs = (until: number | null) => (until === null ? 0 : Math.max(0, until - now()));

  return {
    state: () => current,
    serverState: () => initial,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    select(mode: MapMode): MapMode {
      if (waitMs(current.blockedUntil) > 0) return current.mode;
      if (mode === "satellite" && waitMs(current.satelliteRetryAt) > 0) return current.mode;
      if (mode === current.mode) return mode;
      publish({ mode, satelliteRetryAt: mode === "satellite" ? null : current.satelliteRetryAt, blockedUntil: current.blockedUntil });
      return mode;
    },
    rateLimited(mode: MapMode) {
      // A late 429 from a style that is no longer shown, or a repeat while the
      // map is already blocked, must not extend the cooldown.
      if (mode !== current.mode || current.blockedUntil !== null) return;
      if (mode === "satellite") publish({ mode: "night", satelliteRetryAt: now() + COOLDOWN_MS, blockedUntil: null });
      else publish({ ...current, blockedUntil: now() + COOLDOWN_MS });
    },
    retry() {
      if (waitMs(current.blockedUntil) > 0) return false;
      if (current.blockedUntil !== null) publish({ ...current, blockedUntil: null });
      return true;
    },
    satelliteWaitMs: () => waitMs(current.satelliteRetryAt),
    blockedWaitMs: () => waitMs(current.blockedUntil),
  };
}

export type MapRecovery = ReturnType<typeof createMapRecovery>;

const sessions = new Map<string, MapRecovery>();
export function getMapRecovery(token: string): MapRecovery {
  let session = sessions.get(token);
  if (!session) {
    session = createMapRecovery();
    sessions.set(token, session);
  }
  return session;
}
