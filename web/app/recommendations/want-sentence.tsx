"use client";

import { Fragment, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { text } from "../lib/i18n";
import type { Interest } from "../lib/recommendation-choice";
import { listWords } from "../lib/word-list";
import { interestPhotos } from "./interest-photos";
import styles from "./recommendations.module.css";

/** A word rises out of the line when it is picked, unless it stood there already. */
function Word({ interest, stood, children }: { interest: Interest; stood: boolean; children: string }) {
  const [stands] = useState(stood);
  return (
    <span className={styles.word} data-stands={stands || undefined}>
      <b style={{ color: interestPhotos[interest].tint }}>{children}</b>
    </span>
  );
}

/**
 * The title of the page, which the traveller writes by picking: "Vuku me rijeka, kultura i vino." While nothing is picked the
 * line waits for its first word, and the landscape under the mouse suggests one.
 */
export function WantSentence({ picked, hovered }: { picked: readonly Interest[]; hovered: Interest | null }) {
  const t = text[useLanguage()].rec;
  const [opened] = useState(picked);
  /** Stays while it fades away, after the mouse has left. */
  const [suggested, setSuggested] = useState(hovered);
  if (hovered && hovered !== suggested) setSuggested(hovered);

  if (picked.length === 0) {
    return (
      <h1 className={styles.want} data-part="sentence">
        <span className={styles.visuallyHidden}>{t.question}</span>
        <span aria-hidden="true">
          {t.want[0]}{" "}
          <span className={styles.blank} data-suggests={hovered !== null || undefined}>
            <b style={suggested ? { color: interestPhotos[suggested].tint } : undefined}>{suggested && t.wantWords[suggested]}</b>
          </span>
        </span>
      </h1>
    );
  }

  return (
    <h1 className={styles.want} data-part="sentence" data-long={picked.length > 6 ? "very" : picked.length > 3 || undefined}>
      {t.want[picked.length > 1 ? 1 : 0]}
      {listWords(picked, t.list).map(({ item, before, after }, index) => (
        <Fragment key={item}>
          {" "}
          <span className={styles.together}>
            {before}
            <Word interest={item} stood={picked === opened || (picked.length === 1 && hovered === item)}>{t.wantWords[item]}</Word>
            {index === picked.length - 1 ? "." : after}
          </span>
        </Fragment>
      ))}
    </h1>
  );
}
