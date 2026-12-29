// What stays on /recommendations while it changes: a place that is no longer in the answer until its row has closed, and the
// large photo before until the new one covers it. No runtime imports here: node's test runner loads this file as it is.

type Identified = { readonly id: string };

export type Row<P> = { readonly place: P; readonly leaving: boolean };

/** The rows for a new answer: its places in their order, and after them those that are on their way out. */
export function nextRows<P extends Identified>(rows: readonly Row<P>[], places: readonly P[]): readonly Row<P>[] {
  const staying = new Set(places.map(({ id }) => id));
  return [...places.map((place) => ({ place, leaving: false })), ...rows.filter(({ place }) => !staying.has(place.id)).map(({ place }) => ({ place, leaving: true }))];
}

/** A row has closed. It may have come back in the meantime. */
export function withoutRow<P extends Identified>(rows: readonly Row<P>[], id: string): readonly Row<P>[] {
  return rows.some(({ place, leaving }) => leaving && place.id === id) ? rows.filter(({ place }) => place.id !== id) : rows;
}

/** A large photo. The key is its own, because a place can be opened again before its first photo is gone. */
export type Layer<P> = { readonly key: number; readonly place: P };

/** The photos for the open place, the newest on top. */
export function nextLayers<P extends Identified>(layers: readonly Layer<P>[], open: P | null): readonly Layer<P>[] {
  if (!open) return layers;
  const top = layers[layers.length - 1];
  if (top?.place === open) return layers;
  if (top?.place.id === open.id) return [...layers.slice(0, -1), { ...top, place: open }];
  return [...layers, { key: (top?.key ?? 0) + 1, place: open }];
}

/** A photo has covered everything, so those under it can go. */
export function withoutCovered<P>(layers: readonly Layer<P>[], key: number): readonly Layer<P>[] {
  const at = layers.findIndex((layer) => layer.key === key);
  return at > 0 ? layers.slice(at) : layers;
}
