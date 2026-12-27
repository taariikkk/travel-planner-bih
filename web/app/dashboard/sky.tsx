import { memo } from "react";
import { LAND, RIDGES, SKIES, STARS } from "../lib/day-sky";
import styles from "./day-scene.module.css";

/**
 * The sky and the land under the chosen day. Nothing moves by itself: the day scene sets the strength of the layers and
 * the places of the sun, the moon and the ridges through `data-part`.
 */
export const Sky = memo(function Sky() {
  return (
    <div className={styles.sky} aria-hidden="true">
      {SKIES.map(({ name, colours }) => <i key={name} data-part="air" className={styles.air} style={{ background: `linear-gradient(180deg, ${colours})` }} />)}
      <svg data-part="stars" className={styles.stars} width="100%" height="100%">
        {STARS.map(({ x, y, radius, opacity }) => <circle key={`${x} ${y}`} cx={`${x}%`} cy={`${y}%`} r={radius} opacity={opacity} />)}
      </svg>
      <i data-part="moon" className={styles.moon} />
      <i data-part="sun" className={styles.sun} />
      {RIDGES.map(({ path, drift }) => (
        <svg key={drift} data-part="ridge" data-drift={drift} className={styles.ridge} viewBox={`0 0 ${LAND.width} ${LAND.height}`} preserveAspectRatio="none"><path d={path} /></svg>
      ))}
      <i data-part="stream" className={styles.stream}><i data-part="glint" className={styles.glint} /></i>
      <i className={styles.ground} />
    </div>
  );
});

const PANES = [28, 60, 87];

/** The house where the day ends: stone walls and a steep roof, as in Herzegovina. Its windows are lit when there is a stay. */
export function House({ lit }: { lit: boolean }) {
  return (
    <svg className={styles.house} data-lit={lit || undefined} viewBox="0 0 132 92" aria-hidden="true">
      {lit && <ellipse className={styles.warmth} cx="62" cy="62" rx="62" ry="36" />}
      <path d="M18 40h88v52H18Z" fill="#59625a" /><path d="M78 40h28v52H78Z" fill="#454f49" />
      <path d="M8 42 34 12h60l24 30Z" fill="#7b7f73" /><path d="M78 42 94 12l24 30Z" fill="#5d655c" /><path d="M42 12V2h9v10" fill="#59625a" />
      <path d="M20 54h14M46 48h10M24 82h10M60 86h12M66 58h8" stroke="#3c463f" strokeWidth="1.5" />
      {PANES.map((x) => <path key={x} className={styles.pane} d={`M${x} 70v-10a5 5 0 0 1 10 0v10Z`} />)}
      <path d="M43 92V76a6 6 0 0 1 12 0v16Z" fill="#1a2622" />
    </svg>
  );
}
