import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { sceneProgress } from "../lib/held-scene";
import { useMedia } from "./use-media";

/** A scene holds the screen only where motion is welcome and there is room for it. The CSS has the same query. */
export const HELD_QUERY = "(prefers-reduced-motion: no-preference) and (min-height: 560px)";

export const useIsHeld = () => useMedia(HELD_QUERY);

/** How far a scene stands from the top of the screen, and the sizes that decide how long it lasts. */
export function measureScene(scene: HTMLElement, held: HTMLElement, early: number) {
  const { top, height } = scene.getBoundingClientRect();
  return { top, height, held: held.getBoundingClientRect().height, view: window.innerHeight, early };
}

/**
 * Paints a scene for the place where the page stands: after every render, and once a frame while the page scrolls or
 * changes its size. What `paint` changes goes past React, so scrolling renders nothing.
 */
export function useScene(scene: RefObject<HTMLElement | null>, held: RefObject<HTMLElement | null>, early: number, paint: (progress: number) => void) {
  const latest = useRef(paint);

  function run() {
    if (scene.current && held.current) latest.current(sceneProgress(measureScene(scene.current, held.current, early)));
  }

  useLayoutEffect(() => {
    latest.current = paint;
    run();
  });

  useEffect(() => {
    let frame = 0;
    const ask = () => {
      frame ||= window.requestAnimationFrame(() => {
        frame = 0;
        run();
      });
    };
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
    // `run` reads only refs and a number that never changes for a scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
