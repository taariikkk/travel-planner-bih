"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { joinNames, text } from "../lib/i18n";
import { type Choice, INTERESTS, type Interest, toggleInterest } from "../lib/recommendation-choice";
import type { GroundStore } from "./ground";
import { interestPhotos } from "./interest-photos";
import { createLandscapeDrawing, type LandscapeDrawing } from "./landscape-drawing";
import { Landscapes } from "./landscapes";
import styles from "./recommendations.module.css";
import { TripSentence } from "./trip-sentence";
import { WantSentence } from "./want-sentence";

const FOCUS = INTERESTS.map((interest) => interestPhotos[interest].focusY);
/** More saved interests than this are not named one by one. */
const NAMED = 3;

type Props = {
  choice: Choice; saved: readonly Interest[]; onChange: (choice: Choice) => void;
  /** Learns where the landscapes stand, for the places under them. */
  ground: GroundStore;
};

/** The first screen: a sentence that is written by picking landscapes. */
export function ChoiceStage({ choice, saved, onChange, ground }: Props) {
  const language = useLanguage();
  const t = text[language].rec;
  const { interests } = choice;
  const stage = useRef<HTMLElement>(null);
  const trip = useRef<HTMLDivElement>(null);
  const drawing = useRef<LandscapeDrawing | null>(null);
  const [hovered, setHovered] = useState<Interest | null>(null);

  useLayoutEffect(() => {
    const made = createLandscapeDrawing(stage.current!, FOCUS, ground);
    drawing.current = made;
    return () => {
      drawing.current = null;
      made.destroy();
    };
  }, [ground]);

  // The words above the landscapes decide where these begin.
  useLayoutEffect(() => { drawing.current?.measure(); }, [choice, language, saved.length]);

  useLayoutEffect(() => {
    drawing.current?.show({ picked: INTERESTS.map((interest) => interests.includes(interest)), hovered: hovered && INTERESTS.indexOf(hovered) });
  });

  function startFromSaved() {
    onChange({ ...choice, interests: saved });
    // The line with this button gives way to the one about the trip, so the focus goes there as well.
    requestAnimationFrame(() => trip.current?.querySelector("button")?.focus({ preventScroll: true }));
  }

  return (
    <section ref={stage} className={styles.stage} data-chosen={interests.length > 0 || undefined}>
      <span className={styles.screen} data-part="screen" />
      <div className={styles.say} data-part="say">
        <WantSentence picked={interests} hovered={hovered} />
        <div className={styles.next}>
          <p className={styles.hint}>
            {t.hint}
            {saved.length > 0 && (
              <>
                {" "}
                <button type="button" className={styles.edit} onClick={startFromSaved}>
                  {t.fromSaved(saved.length > NAMED ? "" : joinNames(saved.map((interest) => t.wantWords[interest]), language))}
                </button>
              </>
            )}
          </p>
          <TripSentence ref={trip} trip={choice} onChange={(change) => onChange({ ...choice, ...change })} />
        </div>
      </div>
      <Landscapes
        picked={interests}
        onToggle={(interest) => onChange({ ...choice, interests: toggleInterest(interests, interest) })}
        onEnter={setHovered}
        onLeave={(interest) => setHovered((current) => (current === interest ? null : current))}
        onFollow={(index, clientX) => drawing.current?.follow(index, clientX)}
      />
    </section>
  );
}
