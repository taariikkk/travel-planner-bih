"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { apiFetch, getErrorMessage, type SavedPlace } from "../../lib/api";
import { text, type Language } from "../../lib/i18n";

class SessionExpiredError extends Error {}

type SavedPlacesState = {
  savedIds: ReadonlyMap<string, string>;
  pendingId: string | null;
  toggle(placeId: string): Promise<void>;
  /** Result of the last save or load, for an aria-live line. */
  message: string;
  checking: boolean;
};

// Saving logic moved unchanged from the old places explorer: guests go to login,
// 401/403 sign out and go to login, GET maps placeId → savedId, then POST or DELETE.
export function useSavedPlaces(slug: string, language: Language): SavedPlacesState {
  const { status, token, signOut } = useAuth();
  const router = useRouter();
  const labels = text[language].destinationPage.explorer;
  const [savedIds, setSavedIds] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const loginPath = `/login?returnTo=${encodeURIComponent(`/destinations/${slug}`)}`;

  useEffect(() => {
    if (status !== "authenticated" || !token) return;
    const controller = new AbortController();
    apiFetch("/api/saved-places", { signal: controller.signal }, token)
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) { signOut(); return; }
        if (!response.ok) throw new Error(await getErrorMessage(response, labels.saveLoadError));
        const saved = await response.json() as SavedPlace[];
        const next = new Map<string, string>();
        for (const item of saved) if (item.placeId) next.set(item.placeId, item.id);
        setSavedIds(next);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setMessage(error instanceof Error ? error.message : labels.saveLoadError);
      });
    return () => controller.abort();
  }, [labels.saveLoadError, signOut, status, token]);

  async function toggle(placeId: string) {
    if (status === "guest") {
      router.push(loginPath);
      return;
    }
    if (!token || pendingId) return;
    const savedId = savedIds.get(placeId);
    setPendingId(placeId);
    setMessage("");
    try {
      if (savedId) {
        const response = await apiFetch(`/api/saved-places/${savedId}`, { method: "DELETE" }, token);
        if (response.status === 401 || response.status === 403) throw new SessionExpiredError();
        if (!response.ok) throw new Error(await getErrorMessage(response, labels.saveError));
        setSavedIds((current) => { const next = new Map(current); next.delete(placeId); return next; });
        setMessage(labels.removedMessage);
      } else {
        const response = await apiFetch("/api/saved-places", { method: "POST", body: JSON.stringify({ placeId }) }, token);
        if (response.status === 401 || response.status === 403) throw new SessionExpiredError();
        if (!response.ok) throw new Error(await getErrorMessage(response, labels.saveError));
        const saved = await response.json() as SavedPlace;
        setSavedIds((current) => new Map(current).set(placeId, saved.id));
        setMessage(labels.savedMessage);
      }
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        signOut();
        router.replace(loginPath);
        return;
      }
      setMessage(error instanceof Error ? error.message : labels.saveError);
    } finally {
      setPendingId(null);
    }
  }

  return { savedIds, pendingId, toggle, message, checking: status === "checking" };
}
