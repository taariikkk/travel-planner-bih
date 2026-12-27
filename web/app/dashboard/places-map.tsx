"use client";

import { type PointerEvent, useMemo, useRef } from "react";
import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_SIZE } from "../lib/bih-geo";
import { projectToBih } from "../lib/bih-projection";
import { LABEL_GAP, type LabelSide, type MapPin, nearestPin, placeLabels } from "../lib/map-labels";
import styles from "./places-map.module.css";

const PAD = 30;
const VIEW = { left: -PAD, top: -PAD, right: BIH_SIZE.width + PAD, bottom: BIH_SIZE.height + PAD };
const WIDTH = VIEW.right - VIEW.left;
const HEIGHT = VIEW.bottom - VIEW.top;
/** Letters on a phone, where they are the largest (same in the CSS). */
const LETTERS = 44;
/** How far from a dot a finger still means it. */
const REACH_PX = 28;

/** `major` is a destination: its name is always there when it has room. Other names come with the pointer or the focus. */
export type MapPlace = { id: string; name: string; latitude: number | null; longitude: number | null; major: boolean };

type Props = {
  places: readonly MapPlace[];
  activeId: string | null;
  onActive(id: string | null): void;
  /** Makes a button of every place. Without it the map only repeats a list beside it, and screen readers skip it. */
  onPick?: (id: string) => void;
  label?: string;
};
type Pin = MapPin & { major: boolean; side: LabelSide | null };

function pinsOf(places: readonly MapPlace[]): Pin[] {
  const pins = [...places].sort((left, right) => Number(right.major) - Number(left.major)).flatMap(({ id, name, latitude, longitude, major }) => {
    const point = projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude);
    return point ? [{ id, name, major, x: point[0], y: point[1] }] : [];
  });
  const major = pins.filter((pin) => pin.major);
  const sides = placeLabels(major, { ...VIEW, size: LETTERS });
  return pins.map((pin) => ({ ...pin, side: pin.major ? sides[major.indexOf(pin)] : null }));
}

/** A name that has no room of its own appears where most names do: away from the closer border. */
function labelAt({ x, side }: Pin) {
  switch (side ?? (x > BIH_SIZE.width * 0.6 ? "left" : "right")) {
    case "left": return { x: -LABEL_GAP, y: 0, textAnchor: "end" as const };
    case "top": return { x: 0, y: -LABEL_GAP - LETTERS / 2, textAnchor: "middle" as const };
    case "bottom": return { x: 0, y: LABEL_GAP + LETTERS / 2, textAnchor: "middle" as const };
    default: return { x: LABEL_GAP, y: 0, textAnchor: "start" as const };
  }
}

/** The outline of BiH with a pin for every place. The pointer takes the closest pin, because some lie almost on each other. */
export function PlacesMap({ places, activeId, onActive, onPick, label }: Props) {
  const map = useRef<HTMLDivElement>(null);
  const pins = useMemo(() => pinsOf(places), [places]);

  function under({ clientX, clientY }: { clientX: number; clientY: number }): string | null {
    const box = map.current?.getBoundingClientRect();
    if (!box?.width) return null;
    const unit = WIDTH / box.width;
    return nearestPin(pins, (clientX - box.left) * unit + VIEW.left, (clientY - box.top) * unit + VIEW.top, REACH_PX * unit)?.id ?? null;
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const id = event.pointerType === "mouse" ? under(event) : activeId;
    if (id !== activeId) onActive(id);
  }

  return (
    <div
      ref={map} className={styles.map} data-pick={(onPick && activeId !== null) || undefined} data-lit={activeId !== null || undefined}
      onPointerMove={onPointerMove} onPointerLeave={() => { if (activeId !== null) onActive(null); }}
      onClick={(event) => {
        const id = under(event);
        if (id && onPick) onPick(id);
      }}
    >
      <svg viewBox={`${VIEW.left} ${VIEW.top} ${WIDTH} ${HEIGHT}`} aria-hidden="true">
        <path className={styles.land} d={BIH_OUTLINE_PATH} />
        {pins.map((pin) => (
          <g key={pin.id} className={styles.pin} data-major={pin.major || undefined} data-named={pin.side !== null || undefined} data-active={pin.id === activeId || undefined} transform={`translate(${pin.x.toFixed(1)} ${pin.y.toFixed(1)})`}>
            <circle className={styles.halo} r="46" />
            <circle className={styles.dot} r={pin.major ? 14 : 10} />
            <text {...labelAt(pin)}>{pin.name}</text>
          </g>
        ))}
      </svg>
      {onPick && (
        <ul className={styles.buttons} aria-label={label}>
          {pins.map(({ id, name, x, y }) => (
            <li key={id} style={{ left: `${((x - VIEW.left) / WIDTH) * 100}%`, top: `${((y - VIEW.top) / HEIGHT) * 100}%` }}>
              <button
                type="button" aria-label={name} onFocus={() => onActive(id)} onBlur={() => onActive(null)}
                onClick={(event) => {
                  event.stopPropagation();
                  onPick(id);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
