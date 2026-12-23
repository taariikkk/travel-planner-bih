"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type KeyboardEvent, useCallback, useRef } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { text } from "../lib/i18n";
import { PREFERENCE_STEPS, type Preferences } from "../lib/recommendation-flow";
import { BudgetIcon, ChoiceCards, SeasonIcon } from "./choice-cards";
import { DaysStep } from "./days-step";
import { InterestTiles } from "./interest-tiles";
import { StepRiver } from "./step-river";
import styles from "./recommendations.module.css";

type Props = {
  preferences: Preferences;
  step: number;
  direction: number;
  /** False on first render, so the first step does not steal focus from the page. */
  focusOnStep: boolean;
  pending: boolean;
  onStep: (index: number) => void;
  onToggleInterest: (interest: string) => void;
  onBudget: (value: string) => void;
  onDays: (value: number) => void;
  onSeason: (value: string) => void;
  onSubmit: () => void;
};

const LAST = PREFERENCE_STEPS.length - 1;

/** A step arrives from below going forward and from above going back. */
const stepMotion = {
  enter: (direction: number) => ({ opacity: 0, y: direction > 0 ? 48 : -48 }),
  center: { opacity: 1, y: 0 },
  exit: (direction: number) => ({ opacity: 0, y: direction > 0 ? -32 : 32 }),
};

/**
 * The four questions one at a time, in a panel that shares its outline (layoutId) with the
 * summary bar it folds into once the recommendations are requested.
 */
export function PreferenceFlow(props: Props) {
  const { preferences, step, direction, focusOnStep, pending, onStep, onSubmit } = props;
  const t = text[useLanguage()].rec;
  const reduce = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const titles = [t.interestsTitle, t.budget, t.days, t.season];
  const hints = [t.interestsHint, t.budgetHint, t.daysHint, t.seasonHint];

  // A new step moves focus to its question, so keyboard and screen reader users follow along.
  // The question takes focus as it mounts: with mode="wait" the next step mounts only after the
  // last one has left, so an effect on `step` would focus the heading on its way out.
  const attachHeading = useCallback((node: HTMLHeadingElement | null) => {
    headingRef.current = node;
    if (node && focusOnStep) node.focus({ preventScroll: true });
  }, [focusOnStep]);

  const next = () => (step < LAST ? onStep(step + 1) : onSubmit());

  // Enter on the question itself (where focus lands) moves on; buttons keep their own Enter.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" && event.target === headingRef.current) {
      event.preventDefault();
      next();
    }
  }

  return (
    <motion.div
      layoutId="preferences-shell"
      className={styles.flow}
      style={{ borderRadius: 36 }}
      transition={reduce ? { duration: 0 } : { duration: 0.7, ease: easeOutExpo }}
      onKeyDown={onKeyDown}
    >
      <motion.div
        className={styles.flowInner}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: reduce ? 0 : 0.25 }}
      >
        <header className={styles.flowHead}>
          <p className={tok.eyebrow}>{t.flowLabel}</p>
          <StepRiver names={t.stepNames} step={step} label={t.progress} onSelect={onStep} />
        </header>

        <div className={styles.flowBody}>
          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={step}
              className={styles.stepPane}
              custom={direction}
              variants={reduce ? undefined : stepMotion}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.5, ease: easeOutExpo }}
            >
              <div className={styles.stepHead}>
                <p className={styles.stepCount}>{t.stepOf(step + 1, PREFERENCE_STEPS.length)}</p>
                <h2 ref={attachHeading} tabIndex={-1} className={styles.stepTitle}>
                  <span className={tok.lineMask}>
                    <motion.span
                      className={tok.line}
                      initial={reduce ? false : { y: LINE_HIDDEN }}
                      animate={{ y: "0%" }}
                      transition={{ duration: 0.9, delay: 0.05, ease: easeOutExpo }}
                    >
                      {titles[step]}
                    </motion.span>
                  </span>
                </h2>
                <p className={styles.stepHint}>{hints[step]}</p>
              </div>
              <StepContent {...props} />
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className={styles.flowNav}>
          <p className={styles.flowNote} aria-live="polite">
            {step === 0
              ? (preferences.interests.length === 0 ? t.noInterestsHint : t.selectedCount(preferences.interests.length))
              : <>{t.saved[0]} <span>{t.saved[1]}</span></>}
          </p>
          <div className={styles.flowButtons}>
            {step > 0 && <MagneticButton variant="ghost" onClick={() => onStep(step - 1)}>{t.back}</MagneticButton>}
            <MagneticButton onClick={next} pending={pending}>
              {step < LAST ? t.next : pending ? t.finding : t.find}
            </MagneticButton>
          </div>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function StepContent({ preferences, step, onToggleInterest, onBudget, onDays, onSeason, onStep, onSubmit }: Props) {
  const t = text[useLanguage()].rec;
  const budgetDetails: Record<string, string> = t.budgetDetails;
  const seasonDetails: Record<string, string> = t.seasonDetails;

  switch (PREFERENCE_STEPS[step]) {
    case "interests":
      return <InterestTiles selected={preferences.interests} onToggle={onToggleInterest} />;
    case "budget":
      return (
        <ChoiceCards
          name="budget"
          label={t.budget}
          value={preferences.budgetTier}
          onChange={onBudget}
          choices={t.budgets.map(([value, label], index) => ({
            value,
            label,
            detail: budgetDetails[value] ?? "",
            icon: <BudgetIcon level={(index + 1) as 1 | 2 | 3} />,
          }))}
        />
      );
    case "days":
      return <DaysStep value={preferences.travelDays} onChange={onDays} onConfirm={() => (step < LAST ? onStep(step + 1) : onSubmit())} />;
    default:
      return (
        <ChoiceCards
          name="season"
          label={t.season}
          value={preferences.season}
          onChange={onSeason}
          choices={t.seasons.map(([value, label]) => ({ value, label, detail: seasonDetails[value] ?? "", icon: <SeasonIcon season={value} /> }))}
        />
      );
  }
}
