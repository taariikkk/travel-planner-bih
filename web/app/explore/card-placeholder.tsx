"use client";

import { useLanguage } from "../components/language-provider";
import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_SIZE } from "../lib/bih-geo";
import { projectToBih } from "../lib/bih-projection";
import { formatDestinationType } from "../lib/i18n";
import styles from "./destination-card.module.css";

type Props = {
  type: string;
  latitude: number | null;
  longitude: number | null;
  /** The type label sits in the lower left; small round frames leave it out. */
  showType?: boolean;
};

const PAD = 70;
const VIEW_BOX = `${-PAD} ${-PAD} ${BIH_SIZE.width + PAD * 2} ${BIH_SIZE.height + PAD * 2}`;

/** Stands in for a missing or broken photo: the outline of BiH with the place pinned on it. */
export function CardPlaceholder({ type, latitude, longitude, showType = true }: Props) {
  const language = useLanguage();
  const point = projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude);

  return (
    <div className={styles.placeholder} aria-hidden="true">
      <svg className={styles.placeholderMap} viewBox={VIEW_BOX} preserveAspectRatio="xMidYMid meet">
        <path d={BIH_OUTLINE_PATH} className={styles.placeholderOutline} />
        {point && (
          <g transform={`translate(${point[0]} ${point[1]})`}>
            <circle r="80" className={styles.placeholderRing} />
            <circle r="26" className={styles.placeholderPin} />
          </g>
        )}
      </svg>
      {showType && <span className={styles.placeholderType}>{formatDestinationType(type, language)}</span>}
    </div>
  );
}
