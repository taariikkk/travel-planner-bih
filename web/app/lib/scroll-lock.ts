type ScrollRoot = { clientWidth: number; style: { overflow: string; scrollbarGutter: string } };

/**
 * Locks page scrolling while a full-screen layer is open and returns the unlock.
 * Hiding a classic (non-overlay) scrollbar would widen the page and shift it
 * sideways behind the layer, so its gutter stays reserved while locked.
 */
export function lockPageScroll(root: ScrollRoot, viewportWidth: number): () => void {
  const { overflow, scrollbarGutter } = root.style;
  if (viewportWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
  root.style.overflow = "hidden";
  return () => {
    root.style.overflow = overflow;
    root.style.scrollbarGutter = scrollbarGutter;
  };
}
