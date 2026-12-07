export type MapMode = "satellite" | "streets";
export const MAP_STYLES: Record<MapMode, string> = {
  satellite: "mapbox://styles/mapbox/standard-satellite",
  streets: "mapbox://styles/mapbox/streets-v12",
};

type RecoveryState = { mode: MapMode; blocked: boolean; retryAt: number };

export function mapHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("status" in error)) return undefined;
  return typeof error.status === "number" ? error.status : undefined;
}

// Share failures across the page map, explorer, and client-side navigation.
// No automatic retry: a working fallback must not repeatedly probe a blocked service.
export function createMapRecovery(now: () => number = Date.now) {
  const initialState: RecoveryState = { mode: "satellite", blocked: false, retryAt: 0 };
  let state = initialState;
  const listeners = new Set<() => void>();
  const publish = (next: RecoveryState) => {
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    getSnapshot: () => state,
    getServerSnapshot: () => initialState,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    rateLimited(mode: MapMode) {
      if (state.blocked || mode !== state.mode) return;
      // GL JS errors do not expose rate-limit response headers. Use a conservative
      // 60-second manual retry cooldown, matching Mapbox's documented interval.
      publish({ mode: "streets", blocked: mode === "streets", retryAt: now() + 60_000 });
    },
    retry() {
      if (now() < state.retryAt) return false;
      publish({ mode: state.blocked ? "streets" : "satellite", blocked: false, retryAt: 0 });
      return true;
    },
  };
}

const sessions = new Map<string, ReturnType<typeof createMapRecovery>>();
export function getMapRecovery(token: string | null) {
  const key = token ?? "";
  let session = sessions.get(key);
  if (!session) { session = createMapRecovery(); sessions.set(key, session); }
  return session;
}
