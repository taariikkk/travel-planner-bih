export const easeOutExpo = [0.16, 1, 0.3, 1] as const;
export const easeInOutQuart = [0.76, 0, 0.24, 1] as const;
/** Quick, settled spring for small moving parts: active pills, pins, docking search. */
export const springSnappy = { type: "spring", stiffness: 420, damping: 34, mass: 0.6 } as const;
