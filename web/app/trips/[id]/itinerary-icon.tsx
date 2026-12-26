const PATHS = {
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  up: "M12 19V6m-5.5 5L12 5.5 17.5 11",
  down: "M12 5v13m-5.5-5 5.5 5.5 5.5-5.5",
  back: "M20 12H5m6 6-6-6 6-6",
  next: "M4 12h15m-6-6 6 6-6 6",
  close: "m6 6 12 12M18 6 6 18",
  check: "m5 12.5 4.5 4.5L19 7.5",
  search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-1.8 4.8L20 20",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z",
  clock: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-4.5V12l3 2",
  free: "m12 5 7 7-7 7-7-7Z",
  walk: "M13.5 4.8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM8 13v-2.4l3.4-1.8 2.4 3 3.2 1.2M11.4 8.8l-.7 5.4 3.3 2.4 1 3.9M10.7 14.2 8.6 20.5",
  drive: "M4 17v-4.5L6 7h12l2 5.5V17Zm0-4.5h16M6.5 17v2m11-2v2M7.6 14.8h.01m8.8 0h.01",
  swap: "M7 5v14m-3.5-3.5L7 19l3.5-3.5M17 19V5m-3.5 3.5L17 5l3.5 3.5",
  alert: "M12 9.5v4.3m0 2.9v.01M12 4.2 2.9 19.6h18.2Z",
  map: "m3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2ZM9 4.5v13m6-11v13",
  rise: "M3.5 18.5h17M7 18.5a5 5 0 0 1 10 0M12 10V4m-2.8 2.8L12 4l2.8 2.8M4.6 12.6l1.5 1.1m13.3-1.1-1.5 1.1",
  set: "M3.5 18.5h17M7 18.5a5 5 0 0 1 10 0M12 4v6M9.2 7.2 12 10l2.8-2.8M4.6 12.6l1.5 1.1m13.3-1.1-1.5 1.1",
  bed: "M3 5v14M3 16h18M21 19v-6a3 3 0 0 0-3-3h-7v6M9 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  expand: "M9 4.5H4.5V9M15 4.5h4.5V9M4.5 15v4.5H9m10.5-4.5v4.5H15",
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
