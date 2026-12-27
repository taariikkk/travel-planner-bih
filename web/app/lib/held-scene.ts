// A part of the page that holds the screen while the page goes on: how far it is, and where to scroll for a moment of it.
// Everything is measured in CSS pixels, from the top of the screen. No runtime imports: node's test runner loads this file.

type Scene = {
  /** How tall the screen is. */
  view: number;
  /** How tall the whole scene is, and how tall the part of it that stays on the screen. */
  height: number;
  held: number;
  /** How much of the screen the scene may still have to come up when it starts, from 0 to 1. */
  early: number;
};

const spare = ({ height, held }: Scene) => Math.max(1, height - held);

/** 0 when the scene is about to fill the screen, 1 when it has nothing more to show. */
export function sceneProgress({ top, ...scene }: Scene & { top: number }): number {
  const start = scene.early * scene.view;
  return Math.min(1, Math.max(0, (start - top) / (start + spare(scene))));
}

/** Where the top of the scene stands at that progress. */
export function sceneTopAt({ progress, ...scene }: Scene & { progress: number }): number {
  const start = scene.early * scene.view;
  return start - progress * (start + spare(scene));
}
