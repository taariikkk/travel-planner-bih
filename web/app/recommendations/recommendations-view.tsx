"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../components/auth-provider";
import { useLanguage } from "../components/language-provider";
import { apiFetch, getErrorMessage, type Recommendation, type UserProfile } from "../lib/api";
import { text } from "../lib/i18n";
import { DEFAULT_DAYS, type Preferences } from "../lib/recommendation-flow";
import { PreferenceFlow } from "./preference-flow";
import { PreferenceSummary } from "./preference-summary";
import { RecommendationsHero } from "./recommendations-hero";
import { ResultsStage, type SearchStatus } from "./results-stage";
import styles from "./recommendations.module.css";

/** The map gets at least this long to draw itself, so the search reads even when the API is quick. */
const MIN_SEARCH_MS = 1200;
const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

type Query = { budgetTier: string; travelDays: number; season: string };

/**
 * /recommendations: hero, the four questions one at a time, then the answer on the map of BiH.
 * Interests are saved to the profile (the API scores them from there); the rest go with the request.
 */
export function RecommendationsView() {
  const language = useLanguage();
  const t = text[language].rec;
  const { token, user, profileError, updateUser } = useAuth();
  const reduce = useReducedMotion();

  const [interests, setInterests] = useState<string[]>(() => user?.preferences ?? []);
  const [budgetTier, setBudgetTier] = useState("standard");
  const [travelDays, setTravelDays] = useState(DEFAULT_DAYS);
  const [season, setSeason] = useState("summer");
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [focusOnStep, setFocusOnStep] = useState(false);
  const [flowOpen, setFlowOpen] = useState(true);
  const [status, setStatus] = useState<SearchStatus | "idle">("idle");
  const [results, setResults] = useState<Recommendation[]>([]);
  const [error, setError] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const requestId = useRef(0);
  const lastQuery = useRef<Query | null>(null);
  const previousLanguage = useRef(language);

  const preferences: Preferences = { interests, budgetTier, travelDays, season };

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });

  async function recommend(query: Query, profileToken: string) {
    const response = await apiFetch("/api/destinations/recommend", { method: "POST", body: JSON.stringify({ ...query, language }) }, profileToken);
    if (!response.ok) throw new Error(await getErrorMessage(response, t.unavailable));
    return (await response.json()) as Recommendation[];
  }

  // A new language asks for the same recommendations again, now described in that language.
  useEffect(() => {
    if (previousLanguage.current === language) return;
    previousLanguage.current = language;
    const query = lastQuery.current;
    if (!token || !query || status !== "done") return;
    const id = ++requestId.current;
    recommend(query, token)
      .then((data) => { if (id === requestId.current) setResults(data); })
      .catch(() => { /* The earlier results stay; they are still right, only in the other language. */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs only when the language changes.
  }, [language]);

  function goToStep(index: number) {
    setDirection(index >= step ? 1 : -1);
    setStep(index);
    setFocusOnStep(true);
  }

  function toggleInterest(interest: string) {
    setInterests((current) => (current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest]));
  }

  async function findRecommendations() {
    if (!token || !user) return;
    const id = ++requestId.current;
    const query = { budgetTier, travelDays, season };
    setError("");
    setActiveId(null);
    setStatus("searching");
    setFlowOpen(false);
    // Let the panel fold into the summary before the page glides down to the map.
    window.setTimeout(() => scrollTo("preferences"), reduce ? 0 : 280);
    const started = performance.now();
    try {
      const saved = await apiFetch("/api/users/me", { method: "PUT", body: JSON.stringify({ displayName: user.displayName, preferences: interests }) }, token);
      if (!saved.ok) throw new Error(await getErrorMessage(saved, t.interestsSaveFailed));
      updateUser((await saved.json()) as UserProfile);
      const data = await recommend(query, token);
      if (!reduce) await wait(Math.max(0, MIN_SEARCH_MS - (performance.now() - started)));
      if (id !== requestId.current) return;
      lastQuery.current = query;
      setResults(data);
      setStatus("done");
    } catch (exception) {
      if (id !== requestId.current) return;
      setError(exception instanceof Error ? exception.message : text[language].auth.unexpectedError);
      setStatus("error");
    }
  }

  function editStep(index: number) {
    setDirection(index >= step ? 1 : -1);
    setStep(index);
    setFlowOpen(true);
    setFocusOnStep(true);
    window.setTimeout(() => scrollTo("preferences"), reduce ? 0 : 120);
  }

  if (profileError) {
    return <main className={styles.page}><p className={styles.pageMessage} role="alert">{t.profileUnavailable}</p></main>;
  }

  return (
    <main className={styles.page}>
      <RecommendationsHero onStart={() => scrollTo("preferences")} />
      <div id="preferences" className={styles.journey}>
        {flowOpen ? (
          <PreferenceFlow
            preferences={preferences}
            step={step}
            direction={direction}
            focusOnStep={focusOnStep}
            pending={status === "searching"}
            onStep={goToStep}
            onToggleInterest={toggleInterest}
            onBudget={setBudgetTier}
            onDays={setTravelDays}
            onSeason={setSeason}
            onSubmit={() => void findRecommendations()}
          />
        ) : (
          <PreferenceSummary preferences={preferences} onEdit={editStep} />
        )}
        {status !== "idle" && (
          <ResultsStage
            status={status}
            results={results}
            error={error}
            activeId={activeId}
            onActive={setActiveId}
            onRetry={() => void findRecommendations()}
          />
        )}
      </div>
    </main>
  );
}
