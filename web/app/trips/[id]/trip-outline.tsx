"use client";

import type { ReactNode } from "react";
import type { TripDestination } from "../../lib/api";
import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_RIVERS, BIH_SIZE } from "../../lib/bih-geo";
import { projectToBih } from "../../lib/bih-projection";
import { nameSides } from "../../lib/trip-map";
import styles from "./map-panel.module.css";

const PAD = 40;
const [WIDTH, HEIGHT] = [BIH_SIZE.width + PAD * 2, BIH_SIZE.height + PAD * 2];

/** Stands where the map will be while the trip has no places yet: the country, with where the trip goes on it. */
export function TripOutline({ destinations, children }: { destinations: readonly TripDestination[]; children: ReactNode }) {
  const points = destinations.flatMap(({ id, name, latitude, longitude }) => {
    const point = projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude);
    return point ? [{ id, name, x: point[0], y: point[1] }] : [];
  });
  const sides = nameSides(points, BIH_SIZE.width);

  return (
    <>
      <div className={styles.country} aria-hidden="true">
        <div className={styles.shape}>
          <svg viewBox={`${-PAD} ${-PAD} ${WIDTH} ${HEIGHT}`}>
            <path d={BIH_OUTLINE_PATH} className={styles.land} />
            {BIH_RIVERS.map((river) => <path key={river.name} d={river.d} className={styles.water} />)}
          </svg>
          {points.map(({ id, name, x, y }, index) => (
            <span key={id} className={styles.town} data-side={sides[index] ?? undefined} style={{ left: `${((x + PAD) / WIDTH) * 100}%`, top: `${((y + PAD) / HEIGHT) * 100}%` }}>
              {sides[index] && <b>{name}</b>}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.card}><p className={styles.empty}>{children}</p></div>
    </>
  );
}
