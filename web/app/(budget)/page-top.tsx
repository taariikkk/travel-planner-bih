import styles from "./budget.module.css";

/**
 * All that a page here has of its own, since the scene in the layout draws it. A link takes the reader to the top of the
 * new page, and Next does that only for a page with an element in it.
 */
export function PageTop() {
  return <span className={styles.top} />;
}
