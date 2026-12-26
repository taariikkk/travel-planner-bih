import styles from "./tok.module.css";

/** Draws itself when it appears. */
export function Tick({ size = 18 }: { size?: number }) {
  return (
    <svg className={styles.tick} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" pathLength={1} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
