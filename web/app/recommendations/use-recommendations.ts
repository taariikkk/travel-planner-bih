import { useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "../components/auth-provider";
import { useLanguage } from "../components/language-provider";
import { apiFetch, type Recommendation } from "../lib/api";
import { createLiveResults, type LiveAnswer } from "../lib/live-results";
import { type Choice, choiceQuery, type RecommendationRequest, recommendationRequest } from "../lib/recommendation-choice";
import { useSessionExpiry } from "../trips/trip-api";

type Question = { token: string; request: RecommendationRequest };

/** A place with the trip it was found for: while a new answer is on its way, the words still speak of the trip before. */
export type RankedPlace = Recommendation & { readonly trip: Pick<Choice, "season" | "days"> };

/** Long enough for a quick run of clicks, too short to be noticed. */
const DELAY_MS = 120;

async function ask({ token, request }: Question, signal: AbortSignal): Promise<LiveAnswer<RankedPlace>> {
  try {
    const response = await apiFetch("/api/destinations/recommend", { method: "POST", body: JSON.stringify(request), signal }, token);
    if (!response.ok) return { ok: false, expired: response.status === 401 || response.status === 403 };
    const places = (await response.json()) as Recommendation[];
    const trip = { season: request.season, days: request.travelDays };
    return { ok: true, data: places.map((place) => ({ ...place, trip })) };
  } catch (error) {
    if (signal.aborted) throw error;
    return { ok: false, expired: false };
  }
}

/** The places for a choice. They follow every change of it, and the language as well, since the texts come from the API. */
export function useRecommendations(choice: Choice) {
  const { token } = useAuth();
  const language = useLanguage();
  const [live] = useState(() => createLiveResults<Question, RankedPlace>({ ask, keyOf: ({ request }) => JSON.stringify(request), delayMs: DELAY_MS }));
  const snapshot = useSyncExternalStore(live.subscribe, live.getSnapshot, live.getSnapshot);
  const expire = useSessionExpiry(`/recommendations${choiceQuery(choice)}`);

  useEffect(() => {
    live.show(token && choice.interests.length > 0 ? { token, request: recommendationRequest(choice, language) } : null);
  }, [choice, language, live, token]);

  useEffect(() => () => live.dispose(), [live]);

  useEffect(() => {
    if (snapshot.expired) expire();
  }, [expire, snapshot.expired]);

  return { ...snapshot, retry: live.retry };
}
