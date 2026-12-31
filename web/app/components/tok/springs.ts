import { animate, type MotionValue, motionValue } from "motion/react";

/** Stiffness, damping ratio (1 settles without swinging past) and how close to the end is close enough. */
export type Spring = readonly [stiffness: number, ratio: number, rest: number];

/** The last of the three, for values in pixels and for those between 0 and 1. */
export const PIXEL = 0.05;
export const SHARE = 0.001;

/** Values that springs bring to where they belong. `onChange` hears of every step, so that it can ask for a frame. */
export function createSprings(onChange: () => void) {
  const values = new Set<MotionValue<number>>();
  /** Where every value is on its way to, so that it is sent there only once. */
  const targets = new Map<MotionValue<number>, number>();
  const spring = ([stiffness, ratio, rest]: Spring) => ({ type: "spring", stiffness, damping: 2 * Math.sqrt(stiffness) * ratio, restDelta: rest, restSpeed: rest * 10 }) as const;

  return {
    value(start: number): MotionValue<number> {
      const made = motionValue(start);
      made.on("change", onChange);
      values.add(made);
      return made;
    },
    go(value: MotionValue<number>, to: number, by: Spring, atOnce = false, delay = 0) {
      if (atOnce) {
        targets.set(value, to);
        value.jump(to);
      } else if (targets.get(value) !== to) {
        targets.set(value, to);
        animate(value, to, { ...spring(by), delay });
      }
    },
    /** A push on the way to where the value was sent anyway: so much faster, in units a second. */
    push(value: MotionValue<number>, speed: number, by: Spring) {
      const to = targets.get(value) ?? value.get();
      targets.set(value, to);
      animate(value, to, { ...spring(by), velocity: value.getVelocity() + speed });
    },
    /** Puts a value somewhere, from where the next `go` sets off. */
    put(value: MotionValue<number>, at: number) {
      targets.delete(value);
      value.jump(at);
    },
    /** Whether a value stands where it was sent. */
    arrived: (value: MotionValue<number>) => value.get() === targets.get(value),
    forget(...gone: readonly MotionValue<number>[]) {
      for (const value of gone) {
        targets.delete(value);
        values.delete(value);
        value.destroy();
      }
    },
    destroy() {
      for (const value of values) value.destroy();
      values.clear();
      targets.clear();
    },
  };
}
