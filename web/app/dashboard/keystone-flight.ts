import { STONES_MS } from "../components/trips/bridge-body";
import styles from "./keystone-flight.module.css";

const FLIGHT_MS = 860;
/** The bridge should stand below the floating header. */
const UNDER_HEADER = 96;
/** How often and how many times to look whether the arch still moves. */
const LOOK_EVERY_MS = 90;
const LOOKS = 24;

const pause = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });
const keystoneOf = (dayNumber: number) => document.querySelector<SVGPathElement>(`[data-keystone="${dayNumber}"]`);

/** Scrolls to the bridge when its arches are not on the screen, and waits until the arch of the day stands still. */
export async function showBridge(dayNumber: number): Promise<void> {
  const keystone = keystoneOf(dayNumber);
  const bridge = keystone?.ownerSVGElement;
  if (!bridge) return;
  const { top, bottom, height } = bridge.getBoundingClientRect();
  const view = window.innerHeight;
  if (top < UNDER_HEADER - 40 || bottom > view + 40) {
    window.scrollTo({ top: window.scrollY + top - Math.max(UNDER_HEADER, (view - height) / 2.4), behavior: "smooth" });
  }
  // The page goes up to the bridge, and a long bridge goes sideways to the day.
  const place = () => {
    const box = keystone.getBoundingClientRect();
    return `${Math.round(box.left)} ${Math.round(box.top)}`;
  };
  let last = "";
  for (let look = 0; look < LOOKS && last !== place(); look += 1) {
    last = place();
    await pause(LOOK_EVERY_MS);
  }
}

/**
 * A stone flies from the button that was pressed to the top of the arch. It resolves when the other stones should start to
 * climb, so that the keystone comes last. Without that button on the page it rises from below the screen.
 */
export async function flyStone(dayNumber: number, from: Element | null): Promise<void> {
  const goal = keystoneOf(dayNumber)?.getBoundingClientRect();
  if (!goal?.width) return;
  const start = from?.isConnected ? from.getBoundingClientRect() : null;
  const x = start ? start.left + start.width / 2 - goal.left - goal.width / 2 : 0;
  const y = Math.min(start ? start.top + start.height / 2 : Number.POSITIVE_INFINITY, window.innerHeight + 40) - goal.top - goal.height / 2;

  const stone = document.createElement("i");
  stone.className = styles.stone;
  stone.setAttribute("aria-hidden", "true");
  Object.assign(stone.style, {
    top: `${goal.top + window.scrollY}px`, left: `${goal.left + window.scrollX}px`, width: `${goal.width}px`, height: `${goal.height}px`,
  });
  document.body.append(stone);
  stone.animate([
    { transform: `translate(${x}px, ${y}px) rotate(-34deg) scale(.7)`, opacity: 0 },
    { transform: `translate(${x * 0.88}px, ${y - 34}px) rotate(-26deg) scale(1.5)`, opacity: 1, offset: 0.16 },
    { transform: `translate(${x * 0.28}px, ${Math.min(y, 0) - 46}px) rotate(9deg) scale(1.6)`, opacity: 1, offset: 0.68 },
    { transform: "translate(0, 0) rotate(0) scale(1)", opacity: 1 },
  ], { duration: FLIGHT_MS, easing: "cubic-bezier(.45, .05, .35, 1)", fill: "forwards" })
    // A moment longer, until the keystone of the arch itself is there.
    .finished.then(() => pause(80)).finally(() => stone.remove());
  await pause(FLIGHT_MS - STONES_MS);
}
