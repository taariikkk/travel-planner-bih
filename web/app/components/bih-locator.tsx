import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_SIZE } from "../lib/bih-geo";
import { projectToBih } from "../lib/bih-projection";
import styles from "./bih-locator.module.css";

const PAD = 40;
const VIEW_BOX = `${-PAD} ${-PAD} ${BIH_SIZE.width + PAD * 2} ${BIH_SIZE.height + PAD * 2}`;

type Props = {
  place?: { latitude: number | null; longitude: number | null } | null;
  /** The size of the dot in thousandths of the country; a small locator needs a big one. */
  dot?: number;
  className?: string;
};

/**
 * Where in the country a place is: the outline of BiH with a dot. It stands where a photo would need a credit beside it
 * and has no room for one, or where there is no photo. The name is always in the words next to it.
 */
export function BihLocator({ place, dot = 74, className }: Props) {
  const point = place && projectToBih(BIH_PROJECTION, BIH_SIZE, place.latitude, place.longitude);
  return (
    <svg className={className ? `${styles.locator} ${className}` : styles.locator} viewBox={VIEW_BOX} aria-hidden="true">
      <path d={BIH_OUTLINE_PATH} />
      {point && <circle cx={point[0]} cy={point[1]} r={dot} />}
    </svg>
  );
}
