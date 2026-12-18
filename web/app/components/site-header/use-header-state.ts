"use client";

import { useEffect, useState } from "react";

export type HeaderState = "top" | "scrolled" | "hidden";

/**
 * top: at the very top of the page. scrolled: the bar has become a floating island.
 * hidden: reading down past most of the first screen; scrolling up brings the island back.
 */
export function useHeaderState(): HeaderState {
  const [state, setState] = useState<HeaderState>("top");

  useEffect(() => {
    let lastY = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const goingDown = y > lastY + 2;
      const goingUp = y < lastY - 2;
      if (y < 24) setState("top");
      else if (goingDown && y > window.innerHeight * 0.6) setState("hidden");
      else setState((current) => (current === "hidden" && !goingUp ? "hidden" : "scrolled"));
      lastY = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return state;
}
