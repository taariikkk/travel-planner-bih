"use client";

import { useMemo, useState } from "react";
import { useAuth } from "../components/auth-provider";
import { savedInterests } from "../lib/recommendation-choice";
import { ChoiceStage } from "./choice-stage";
import { createGround } from "./ground";
import { LandscapeCredits } from "./landscape-credits";
import { Places } from "./places";
import styles from "./recommendations.module.css";
import { useChoice } from "./use-choice";
import { useRecommendations } from "./use-recommendations";

/**
 * /recommendations: what draws the traveller, and under it the places that answer. Every change asks for new places at once.
 * The interests of the profile are only offered as a start: trying things out here never changes the profile.
 */
export function RecommendationsView() {
  const { user } = useAuth();
  const { choice, change, place, keepPlace } = useChoice();
  const { status, results, stale, retry } = useRecommendations(choice);
  const [ground] = useState(createGround);
  const saved = useMemo(() => savedInterests(user?.preferences ?? []), [user]);

  return (
    <main className={styles.page}>
      <ChoiceStage choice={choice} saved={saved} onChange={change} ground={ground} />
      <Places status={status} places={results} stale={stale} choice={choice} remembered={place} onRemember={keepPlace} ground={ground} onRetry={retry} />
      <LandscapeCredits />
    </main>
  );
}
