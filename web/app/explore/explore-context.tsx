"use client";

import { useRouter } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { buildExploreHref, type ExploreSearchParams } from "./search-params";

type NavigateOptions = { scrollToResults?: boolean };

type ExploreContextValue = {
  /** The filters being shown: the URL's, or the ones just chosen while their results load. */
  params: ExploreSearchParams;
  pending: boolean;
  navigate: (next: ExploreSearchParams, options?: NavigateOptions) => void;
  /** The destination highlighted on both the list and the map. */
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  heroSearchVisible: boolean;
  setHeroSearchVisible: (visible: boolean) => void;
};

const ExploreContext = createContext<ExploreContextValue | null>(null);

/**
 * Filters live in the URL. Changing one keeps the current results on screen (dimmed) until the
 * new ones arrive, instead of swapping the page for the loading screen.
 */
export function ExploreProvider({ params, children }: { params: ExploreSearchParams; children: ReactNode }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [pending, startTransition] = useTransition();
  const [optimisticParams, setOptimisticParams] = useOptimistic(params);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [heroSearchVisible, setHeroSearchVisible] = useState(true);
  const scrollRequest = useRef<"results" | "keep" | null>(null);

  const navigate = useCallback((next: ExploreSearchParams, options?: NavigateOptions) => {
    scrollRequest.current = options?.scrollToResults ? "results" : "keep";
    startTransition(() => {
      setOptimisticParams(next);
      router.push(buildExploreHref(next), { scroll: false });
    });
  }, [router, setOptimisticParams]);

  // Once new results are on screen, show them from the top: always after a search, and after a
  // filter change only if the reader had already scrolled past the start of the list.
  useEffect(() => {
    if (pending || !scrollRequest.current) return;
    const request = scrollRequest.current;
    scrollRequest.current = null;
    const results = document.getElementById("results");
    if (!results) return;
    if (request === "results" || results.getBoundingClientRect().top < 0) {
      results.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }, [pending, reduce]);

  const value = useMemo<ExploreContextValue>(() => ({
    params: optimisticParams, pending, navigate, activeId, setActiveId, heroSearchVisible, setHeroSearchVisible,
  }), [optimisticParams, pending, navigate, activeId, heroSearchVisible]);

  return <ExploreContext.Provider value={value}>{children}</ExploreContext.Provider>;
}

export function useExplore(): ExploreContextValue {
  const value = useContext(ExploreContext);
  if (!value) throw new Error("useExplore must be used inside ExploreProvider");
  return value;
}
