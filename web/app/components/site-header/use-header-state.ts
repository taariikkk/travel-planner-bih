"use client";

import { useMotionValueEvent, useScroll } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { type HeaderScroll, type HeaderState, nextHeaderState } from "../../lib/header-state";

export type { HeaderState };

/**
 * Follows the page scroll through motion's shared scroll value, so the header adds no listener
 * of its own and re-renders only when its state really changes.
 */
export function useHeaderState(): HeaderState {
  const { scrollY } = useScroll();
  const [state, setState] = useState<HeaderState>("top");
  const scroll = useRef<HeaderScroll>({ state: "top", lastY: 0 });

  function update(y: number) {
    const next = nextHeaderState(scroll.current, y, window.innerHeight);
    scroll.current = next;
    setState(next.state);
  }

  useMotionValueEvent(scrollY, "change", update);

  // A page opened mid-way (reload, back navigation) starts as the island, not at the top.
  useEffect(() => {
    update(window.scrollY);
  }, []);

  return state;
}
