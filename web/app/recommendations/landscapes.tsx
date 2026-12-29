"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { useLanguage } from "../components/language-provider";
import { text } from "../lib/i18n";
import { INTERESTS, type Interest } from "../lib/recommendation-choice";
import { interestPhotos, photoCredit } from "./interest-photos";
import styles from "./recommendations.module.css";

type Props = {
  picked: readonly Interest[];
  onToggle: (interest: Interest) => void;
  /** The mouse or the keyboard came to a landscape, and left it. */
  onEnter: (interest: Interest) => void;
  onLeave: (interest: Interest) => void;
  onFollow: (index: number, clientX: number) => void;
};

/**
 * Nine landscapes side by side, one for every interest, with river banks between them. These are only the parts:
 * landscape-drawing.ts finds them by `data-part` and gives them their place, outline and light.
 */
export function Landscapes({ picked, onToggle, onEnter, onLeave, onFollow }: Props) {
  const t = text[useLanguage()].rec;

  return (
    <div className={styles.bands} data-part="bands" role="group" aria-label={t.interests}>
      <div className={styles.track} data-part="track">
        {t.interestOptions.map(([interest, label], index) => {
          const photo = interestPhotos[interest];
          return (
            <button
              key={interest}
              type="button"
              className={styles.band}
              data-part="band"
              style={{ "--tint": photo.tint } as CSSProperties}
              aria-pressed={picked.includes(interest)}
              aria-label={label}
              onClick={() => onToggle(interest)}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") onEnter(interest); }}
              onPointerLeave={() => onLeave(interest)}
              onPointerMove={(event) => { if (event.pointerType === "mouse") onFollow(index, event.clientX); }}
              onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) onEnter(interest); }}
              onBlur={() => onLeave(interest)}
            >
              {/* The strip stays dark, with its name, until the photo is there and also when it never comes. */}
              <Image
                className={styles.photo}
                data-part="photo"
                src={photo.src}
                alt=""
                width={1200}
                height={1600}
                sizes="(max-width: 599px) 240px, (max-width: 899px) 420px, (max-width: 1999px) 620px, 800px"
                loading="eager"
                draggable={false}
                onLoad={(event) => { event.currentTarget.dataset.loaded = ""; }}
              />
              <span className={styles.side} />
              <span className={styles.veil} data-part="veil" />
              <span className={styles.foot} />
              <small className={styles.by} data-part="credit">{photoCredit(t.photoBy, photo)}</small>
              <span className={styles.name} data-part="name">{label}</span>
              <span className={styles.uprightName} data-part="upright-name">{label}</span>
            </button>
          );
        })}
        <svg className={styles.banks} aria-hidden="true">
          {INTERESTS.slice(1).map((interest) => <path key={interest} className={styles.bank} data-part="bank" />)}
          {/* Only for a phone. Beside a computer the lines are the beginning of the ribbons in places.tsx. */}
          <g className={styles.lines} data-part="lines">
            {INTERESTS.map((interest) => <path key={interest} data-part="line" stroke={interestPhotos[interest].line} />)}
          </g>
        </svg>
      </div>
    </div>
  );
}
