import { useCallback, useSyncExternalStore } from "react";

/**
 * Whole seconds left until `until`. Ticks only while a countdown is running and shown, and renders once per second
 * (the snapshot is an integer).
 */
export function useCountdown(until: number | null, enabled: boolean): number {
  const subscribe = useCallback((onTick: () => void) => {
    if (!enabled || until === null) return () => {};
    const timer = window.setInterval(() => {
      onTick();
      if (Date.now() >= until) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [enabled, until]);
  const seconds = useCallback(() => (until === null ? 0 : Math.max(0, Math.ceil((until - Date.now()) / 1000))), [until]);
  return useSyncExternalStore(subscribe, seconds, () => 0);
}
