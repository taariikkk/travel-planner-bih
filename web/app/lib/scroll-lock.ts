type ScrollRoot = { clientWidth: number; style: { overflow: string; scrollbarGutter: string } };

/** What a locked page goes back to, and how many layers still need the lock. */
const locks = new WeakMap<ScrollRoot, { layers: number; overflow: string; scrollbarGutter: string }>();

/**
 * Locks page scrolling while a full-screen layer is open and returns the unlock.
 * Hiding a classic (non-overlay) scrollbar would widen the page and shift it
 * sideways behind the layer, so its gutter stays reserved while locked.
 * Layers can lie on each other and, when the page itself is left, close in any order.
 */
export function lockPageScroll(root: ScrollRoot, viewportWidth: number): () => void {
  const lock = locks.get(root) ?? { layers: 0, overflow: root.style.overflow, scrollbarGutter: root.style.scrollbarGutter };
  if (lock.layers === 0 && viewportWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
  lock.layers += 1;
  locks.set(root, lock);
  root.style.overflow = "hidden";
  let holds = true;
  return () => {
    if (!holds) return;
    holds = false;
    lock.layers -= 1;
    if (lock.layers > 0) return;
    locks.delete(root);
    root.style.overflow = lock.overflow;
    root.style.scrollbarGutter = lock.scrollbarGutter;
  };
}
