"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId, useState } from "react";
import { formatKmRange, formatMonths, formatRecommendedStay, formatStayRange, formatTag, type Language, text } from "../../lib/i18n";
import { foldStory, type Season, seasonStates, splitLede } from "./story-text";
import type { Destination } from "./types";
import styles from "./story.module.css";

type Props = { destination: Destination; language: Language; currentMonth: number };

/** Months each season covers, starting with its first month (1 = January). */
const SEASON_START: Record<Season, number> = { spring: 3, summer: 6, autumn: 9, winter: 12 };

/** "About the place": the description as a lede and body beside the facts for planning a visit. */
export function DestinationStory({ destination, language, currentMonth }: Props) {
  const labels = text[language].destinationPage.story;
  const extras = text[language].destinationExtras;
  const reduce = useReducedMotion();
  const restId = useId();
  const [expanded, setExpanded] = useState(false);

  const { lede, body } = splitLede(destination.description ?? "");
  const hasText = Boolean(lede || body.length);
  const { foldable, shown, rest } = foldStory(body);
  const descriptionLanguage = destination.descriptionLanguage ?? language;

  const seasons = seasonStates(destination.bestSeasons);
  const seasonNames = Object.fromEntries(text[language].rec.seasons) as Record<Season, string>;
  const activeSeasons = seasons.filter((state) => state.active).map((state) => seasonNames[state.season].toLocaleLowerCase(language));
  const seasonWords = activeSeasons.length
    ? new Intl.ListFormat(language, { style: "long", type: "conjunction" }).format(activeSeasons)
    : null;
  // Curated best months are formatted per language; otherwise the stored text, when it is in this language.
  const bestTime = formatMonths(destination.bestMonths, language)
    ?? (destination.bestTimeToVisitLanguage === language && destination.bestTimeToVisit.trim() ? destination.bestTimeToVisit.trim() : null);
  const recommended = destination.suggestedStayRecommendedDays;
  const budget = destination.dailyBudget;
  const budgetParts = budget
    ? ([["mealsAndDrinks", budget.mealsAndDrinks], ["admissions", budget.admissions]] as const)
      .flatMap(([key, range]) => (range ? [{ key, label: labels.budgetParts[key], value: formatKmRange(range, language) }] : []))
    : [];
  const showWhen = Boolean(seasonWords || bestTime);

  return (
    <section className={styles.story} aria-labelledby="story-title">
      <div className={styles.text}>
        <h2 id="story-title" className={styles.title}>{labels.title}</h2>
        {hasText ? (
          <div lang={descriptionLanguage} className={styles.prose}>
            {lede && <p className={styles.lede}>{lede}</p>}
            {shown.length > 0 && (
              <div className={styles.body} data-folded={(foldable && !expanded) || undefined}>
                {shown.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
              </div>
            )}
            {rest.length > 0 && (
              <motion.div
                id={restId}
                className={styles.body}
                hidden={!expanded}
                initial={false}
                animate={{ opacity: expanded ? 1 : 0 }}
                transition={{ duration: reduce ? 0 : 0.6, ease: "easeOut" }}
              >
                {rest.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
              </motion.div>
            )}
            {rest.length > 0 && (
              <button
                type="button"
                className={styles.more}
                aria-expanded={expanded}
                aria-controls={restId}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? labels.readLess : labels.readMore}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" data-open={expanded || undefined}>
                  <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
        ) : (
          <p className={styles.empty}>{labels.empty}</p>
        )}
        {hasText && descriptionLanguage !== language && (
          <p className={styles.note}>{labels.languageNote[descriptionLanguage === "en" ? "en" : "bs"]}</p>
        )}
        {hasText && destination.descriptionAttribution && (
          <p className={styles.note}>
            {extras.descriptionAttribution}:{" "}
            <a href={destination.descriptionAttribution.url} target="_blank" rel="noreferrer">{destination.descriptionAttribution.license}</a>
          </p>
        )}
      </div>

      <dl className={styles.facts}>
        {showWhen && (
          <div className={styles.fact}>
            <dt>{labels.whenToGo}</dt>
            <dd className={styles.when}>
              <SeasonDial seasons={seasons} currentMonth={currentMonth} />
              <span className={styles.whenText}>
                {seasonWords && <span className={styles.seasonWords}>{seasonWords.charAt(0).toLocaleUpperCase(language) + seasonWords.slice(1)}</span>}
                {bestTime && <span className={styles.bestTime}>{bestTime}</span>}
              </span>
            </dd>
          </div>
        )}
        <div className={styles.fact}>
          <dt>{labels.howLong}</dt>
          <dd className={styles.stayText}>
            <span className={styles.stay}>{formatStayRange(destination.suggestedStayMinDays, destination.suggestedStayMaxDays, language)}</span>
            {recommended != null && <span className={styles.bestTime}>{formatRecommendedStay(recommended, language)}</span>}
          </dd>
        </div>
        {budget && (
          <div className={styles.fact}>
            <dt>{labels.budget}</dt>
            <dd className={styles.budget}>
              <span className={styles.stay}>{formatKmRange(budget.total, language)}</span>
              {budgetParts.length > 0 && (
                <ul className={styles.budgetParts}>
                  {budgetParts.map((part) => <li key={part.key}><span>{part.label}</span><span>{part.value}</span></li>)}
                </ul>
              )}
              <span className={styles.budgetNote}>
                {labels.budgetNote}{budget.excludes.length > 0 && <> {labels.budgetExcludes(budget.excludes)}</>}
              </span>
            </dd>
          </div>
        )}
        {destination.tags.length > 0 && (
          <div className={styles.fact}>
            <dt>{labels.tags}</dt>
            <dd>
              <ul className={styles.tags}>{destination.tags.map((tag) => <li key={tag}>{formatTag(tag, language)}</li>)}</ul>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

const DIAL = 44;
const polar = (radius: number, degrees: number) => {
  const angle = (degrees * Math.PI) / 180;
  return [DIAL + radius * Math.sin(angle), DIAL - radius * Math.cos(angle)] as const;
};
const monthAngle = (month: number) => (month - 1) * 30;

function arc(radius: number, from: number, to: number) {
  const [x0, y0] = polar(radius, from);
  const [x1, y1] = polar(radius, to);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${radius} ${radius} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** A year as a ring: January at the top, twelve month ticks, the best seasons in jade and a dot on this month. */
function SeasonDial({ seasons, currentMonth }: { seasons: ReturnType<typeof seasonStates>; currentMonth: number }) {
  const [dotX, dotY] = polar(38, monthAngle(currentMonth) + 15);
  return (
    <svg className={styles.dial} width={DIAL * 2} height={DIAL * 2} viewBox={`0 0 ${DIAL * 2} ${DIAL * 2}`} aria-hidden="true">
      <circle cx={DIAL} cy={DIAL} r="30" className={styles.dialFace} />
      {Array.from({ length: 12 }, (_, index) => {
        const [x0, y0] = polar(26, index * 30);
        const [x1, y1] = polar(30, index * 30);
        return <line key={index} x1={x0} y1={y0} x2={x1} y2={y1} className={styles.dialTick} />;
      })}
      {seasons.map(({ season, active }) => {
        const start = monthAngle(SEASON_START[season]);
        return <path key={season} d={arc(38, start + 2, start + 88)} className={styles.dialArc} data-active={active || undefined} />;
      })}
      <circle cx={dotX} cy={dotY} r="3.5" className={styles.dialNow} />
    </svg>
  );
}
