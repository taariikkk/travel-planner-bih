import { BIH_LOGO, BIH_PINS } from "../lib/bih-geo";
import styles from "./brand-mark.module.css";

// Brand mark: the outline of Bosnia and Herzegovina with a route from Banja Luka
// through Sarajevo to Mostar, drawn from the same Natural Earth data as the home map.
const markPoint = (name: string) => {
  const [x, y] = BIH_PINS[name];
  const round = (value: number) => Math.round(value * 100) / 100;
  return [round(BIH_LOGO.x0 + x * BIH_LOGO.scale), round(BIH_LOGO.y0 + y * BIH_LOGO.scale)] as const;
};
const [routeStartX, routeStartY] = markPoint("Banja Luka");
const [routeViaX, routeViaY] = markPoint("Sarajevo");
const [routeEndX, routeEndY] = markPoint("Mostar");
const MARK_ROUTE = `M${routeStartX} ${routeStartY}Q${routeViaX - 1.5} ${routeStartY + 0.5} ${routeViaX} ${routeViaY}Q${routeViaX - 0.5} ${routeEndY} ${routeEndX} ${routeEndY}`;

/** Colours come from --mark-accent and --mark-ink, so each theme sets them once. The route flows while its link is hovered. */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg className={styles.mark} width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path className={styles.land} d={BIH_LOGO.path} />
      <path className={styles.route} d={MARK_ROUTE} pathLength={1} />
      <circle className={styles.start} cx={routeStartX} cy={routeStartY} r="1.5" />
      <circle className={styles.pin} cx={routeEndX} cy={routeEndY} r="2.3" />
    </svg>
  );
}
