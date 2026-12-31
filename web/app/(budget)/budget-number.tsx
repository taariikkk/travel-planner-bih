import { type Language, text } from "../lib/i18n";
import styles from "./budget.module.css";

/**
 * What the drawing needs for the amount: the same digits as an edge, as empty glass and as the cut of their water. The
 * edge is as wide outside as inside, and the glass covers what would show of it where the parts of a digit cross.
 */
export function BudgetNumber({ language, loading = false }: { language: Language; loading?: boolean }) {
  return (
    <div className={styles.room} data-part="room">
      <svg className={styles.number} aria-hidden="true">
        <defs>
          <clipPath id="budget-digits"><path data-part="digits" /></clipPath>
          <linearGradient id="budget-water" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#7fdac6" /><stop offset="1" stopColor="#3f9c89" /></linearGradient>
        </defs>
        <path className={styles.rim} vectorEffect="non-scaling-stroke" data-part="digits" />
        <path className={styles.glass} data-part="digits" />
        <g data-part="water" display="none" clipPath="url(#budget-digits)">
          <path className={styles.behind} data-part="water-back" />
          <path fill="url(#budget-water)" data-part="water-front" />
          <path className={styles.surface} data-part="water-line" />
        </g>
        <text className={styles.unit} data-part="unit">{!loading && text[language].destinationPage.story.currency}</text>
      </svg>
    </div>
  );
}

/** What pours between the number and a band, over everything else in the scene. */
export function BudgetPour() {
  return (
    <svg className={styles.pour} aria-hidden="true">
      <defs>
        <linearGradient id="budget-jet" gradientUnits="userSpaceOnUse" x1="0" x2="0" data-part="jet-colour"><stop offset=".72" stopColor="#5dc1ac" /><stop offset="1" /></linearGradient>
      </defs>
      <g data-part="pour" display="none">
        <path fill="url(#budget-jet)" data-part="jet" />
        {Array.from({ length: 8 }, (_, index) => <circle key={index} data-part="drop" />)}
      </g>
    </svg>
  );
}
