"use client";

import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { BIH_CORE, BIH_OUTLINE_PATH, BIH_SIZE } from "../lib/bih-geo";
import { text } from "../lib/i18n";
import { useExplore } from "./explore-context";
import { activeFilterKeys } from "./search-params";
import styles from "./explore.module.css";

/** Nothing matched: a quiet sonar over the country and one way out, clearing the filters. */
export function EmptyResults() {
  const labels = text[useLanguage()].explore;
  const { params, navigate } = useExplore();
  const hasFilters = activeFilterKeys(params).length > 0;

  return (
    <div className={styles.empty}>
      <svg className={styles.emptyMap} viewBox={`-40 -40 ${BIH_SIZE.width + 80} ${BIH_SIZE.height + 80}`} aria-hidden="true">
        <path d={BIH_OUTLINE_PATH} className={styles.emptyOutline} />
        {[0, 1, 2].map((wave) => (
          <circle
            key={wave}
            cx={BIH_CORE.x}
            cy={BIH_CORE.y}
            r={BIH_CORE.radius}
            className={styles.sonar}
            style={{ animationDelay: `${wave * 1.2}s` }}
          />
        ))}
        <circle cx={BIH_CORE.x} cy={BIH_CORE.y} r="10" className={styles.sonarCore} />
      </svg>
      <div className={styles.emptyCopy}>
        <h3>{labels.emptyTitle}</h3>
        <p>{labels.emptyText}</p>
        {hasFilters && (
          <MagneticButton variant="ghost" onClick={() => navigate({ q: "", type: "", region: "" })}>
            {labels.reset}
          </MagneticButton>
        )}
      </div>
    </div>
  );
}
