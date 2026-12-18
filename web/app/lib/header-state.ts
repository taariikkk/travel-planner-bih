export type HeaderState = "top" | "scrolled" | "hidden";

export type HeaderScroll = { state: HeaderState; lastY: number };

/** Below this the bar rests at the top of the page. */
const TOP_ZONE = 24;
/** Scroll movement smaller than this keeps the current state, so the island never flickers. */
const JITTER = 6;
/** Reading down past this share of the first screen hides the island. */
const HIDE_AFTER = 0.6;

/**
 * top: at the very top of the page. scrolled: the bar has become a floating island.
 * hidden: reading down past most of the first screen; scrolling up brings the island back.
 */
export function nextHeaderState(current: HeaderScroll, y: number, viewportHeight: number): HeaderScroll {
  if (y < TOP_ZONE) return { state: "top", lastY: y };
  const delta = y - current.lastY;
  if (Math.abs(delta) < JITTER) {
    return { state: current.state === "top" ? "scrolled" : current.state, lastY: current.lastY };
  }
  if (delta > 0 && y > viewportHeight * HIDE_AFTER) return { state: "hidden", lastY: y };
  return { state: "scrolled", lastY: y };
}
