/**
 * The budget as water under a stone bridge: the crown of the arch is the plan, the water is what was spent. All numbers
 * are units of the drawing's own viewBox; y grows downwards.
 */
export const GAUGE = {
  width: 600,
  height: 320,
  /** The empty bed. */
  floor: 290,
  /** The plan: the highest point of the opening. */
  crown: 70,
  /** The highest water it shows, however far over the plan. */
  top: 37,
} as const;

export type Wave = {
  /** 0 at rest, 1 while the water rises or falls. */
  surge: number;
  /** Where the wave is along the surface; growing it makes the wave travel. */
  phase: number;
};

export const CALM: Wave = { surge: 0, phase: 0 };

const HIGHEST = 1.15;
// Close to the plan the eye cannot tell which side of it the water is on, so it keeps clear of it on both.
const JUST_UNDER = 0.97;
const JUST_OVER = 1.04;
/** The first expense wets the bed, also beside a plan it is nothing to. */
const FILM = 0.015;

const STEP = 8;
const REST_WAVE = 5;
const SURGE_WAVE = 16;

/** How high the water stands: 0 dry, 1 exactly the plan, 1.15 the most it shows. Dry without a plan. */
export function waterShare(plannedKm: number | null, totalKm: number): number {
  if (plannedKm === null || plannedKm <= 0 || totalKm <= 0) return 0;
  const share = totalKm / plannedKm;
  if (totalKm === plannedKm) return 1;
  return share < 1 ? Math.min(JUST_UNDER, Math.max(FILM, share)) : Math.min(HIGHEST, Math.max(JUST_OVER, share));
}

export function surfaceY(share: number): number {
  return Math.round((GAUGE.floor - share * (GAUGE.floor - GAUGE.crown)) * 100) / 100;
}

/** The opening of the bridge from bank to bank: a wide, shallow arch, open at the bed. */
export function archPath(): string {
  const { floor, crown } = GAUGE;
  return `M70 ${floor}L70 232C70 128 176 ${crown} 300 ${crown}C424 ${crown} 530 128 530 232L530 ${floor}`;
}

/** The surface as an open line, `inset` below itself. Waves hang from the level, so they never reach above it. */
export function surfaceLine(share: number, { surge, phase }: Wave, inset = 0): string {
  const level = surfaceY(share);
  const height = Math.min(REST_WAVE + SURGE_WAVE * surge, GAUGE.floor - level);
  const points: string[] = [];
  for (let x = 0; x <= GAUGE.width; x += STEP) {
    const swing = Math.sin(x / 52 - phase) * 0.7 + Math.sin(x / 23 - phase * 1.6 + 1.3) * 0.3;
    const y = Math.min(GAUGE.floor, level + (height * (1 - swing)) / 2 + inset);
    points.push(`${x} ${y.toFixed(1)}`);
  }
  return `M${points.join("L")}`;
}

/** The body of the water across the whole drawing, closed along the bed. */
export function waterPath(share: number, wave: Wave): string {
  return `${surfaceLine(share, wave)}L${GAUGE.width} ${GAUGE.floor}L0 ${GAUGE.floor}Z`;
}
