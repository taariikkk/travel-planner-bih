import { useSyncExternalStore } from "react";

/**
 * The item under the mouse, in the list or on the map. It stands outside React's state, because moving over the list
 * must not render the whole plan.
 */
export function createHover() {
  let hovered: string | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => hovered,
    set(itemId: string | null) {
      if (itemId === hovered) return;
      hovered = itemId;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export type Hover = ReturnType<typeof createHover>;

const nothing = () => null;

export function useHovered(hover: Hover): string | null {
  return useSyncExternalStore(hover.subscribe, hover.get, nothing);
}

/** Renders only the item that gains or loses the hover. */
export function useIsHovered(hover: Hover, itemId: string): boolean {
  return useSyncExternalStore(hover.subscribe, () => hover.get() === itemId, () => false);
}

/** For whatever stands for an item: only a mouse hovers, a finger leaves the hover behind. */
export function hoverHandlers(hover: Hover, itemId: string) {
  return {
    onPointerEnter: (event: { pointerType: string }) => { if (event.pointerType === "mouse") hover.set(itemId); },
    onPointerLeave: () => { if (hover.get() === itemId) hover.set(null); },
  };
}
