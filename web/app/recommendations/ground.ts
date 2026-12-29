/** The line under the name of a landscape: its ends, how much of it is drawn, and how open the landscape is. */
export type GroundLine = { left: number; right: number; share: number; open: number };

/** What the landscapes look like at the moment, for the places that stand under them. */
export type Ground = {
  wide: boolean;
  /** The page, and the height of the first screen. */
  width: number; screen: number;
  /** Where the landscapes end, from the top of the page. */
  foot: number;
  /** How far they are swiped aside on a phone. */
  swiped: number;
  lines: readonly GroundLine[];
};

/** Carries the ground from one drawing to the other. Both draw in the same frame, the landscapes first. */
export function createGround() {
  let ground: Ground | null = null;
  let rest: readonly number[] = [];
  let lent: readonly SVGPathElement[] = [];
  const listeners = new Set<(atOnce: boolean) => void>();

  return {
    get: () => ground,
    /**
     * The banks where the landscapes are going to stand, known before anything has moved. The mouse is left out of it, so that
     * a ribbon never changes its side because of a landscape that only looks larger for a moment.
     */
    rest: () => rest,
    settle(edges: readonly number[]) { rest = edges; },
    /**
     * On a phone the lines under the names are swiped with the landscapes, and the ribbons that begin there have to go along.
     * So the landscapes lend theirs to whoever draws the ribbons. y begins at the foot there as well.
     */
    lent: () => lent,
    lend(lines: readonly SVGPathElement[]) { lent = lines; },
    /** `atOnce`: the landscapes were drawn outside of a frame, so whoever stands on them has to follow now. */
    tell(next: Ground, atOnce: boolean) {
      ground = next;
      for (const listener of [...listeners]) listener(atOnce);
    },
    listen(listener: (atOnce: boolean) => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export type GroundStore = ReturnType<typeof createGround>;
