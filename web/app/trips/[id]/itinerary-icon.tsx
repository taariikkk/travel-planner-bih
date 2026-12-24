const PATHS = {
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  up: "M12 19V6m-5.5 5L12 5.5 17.5 11",
  down: "M12 5v13m-5.5-5 5.5 5.5 5.5-5.5",
  back: "M20 12H5m6 6-6-6 6-6",
  close: "m6 6 12 12M18 6 6 18",
  check: "m5 12.5 4.5 4.5L19 7.5",
  search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-1.8 4.8L20 20",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z",
  clock: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-4.5V12l3 2",
  free: "m12 5 7 7-7 7-7-7Z",
} as const;

/** Two columns of dots: the grip. Three in a row: more actions. */
const DOTS = {
  grip: [[9, 6], [15, 6], [9, 12], [15, 12], [9, 18], [15, 18]],
  more: [[6, 12], [12, 12], [18, 12]],
} as const;

type Props = { name: keyof typeof PATHS | keyof typeof DOTS; size?: number };

export function ItineraryIcon({ name, size = 18 }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {name === "grip" || name === "more"
        ? DOTS[name].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="currentColor" />)
        : <path d={PATHS[name]} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
