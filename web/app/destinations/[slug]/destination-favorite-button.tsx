"use client";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import tok from "../../components/tok/tok.module.css";
import { apiFetch, getErrorMessage, type SavedPlace } from "../../lib/api";
import { text } from "../../lib/i18n";
import styles from "./destination.module.css";

type FavoriteState = {
  saved: boolean;
  disabled: boolean;
  busy: boolean;
  guest: boolean;
  message: string;
  /** The button whose click produced the message; only that one shows and announces it. */
  messageFrom: string | null;
  /** Saved destinations could not be loaded; shown by every button, announced by none. */
  loadError: string;
  toggle(from: string): void;
};

const FavoriteContext = createContext<FavoriteState | null>(null);

/**
 * Whether the destination is saved, shared by every save button on the page, so the one in the
 * arrival and the one at the end always agree. Guests go to login; 401/403 sign the user out.
 */
export function FavoriteDestinationProvider({ destinationId, slug, children }: { destinationId: string; slug: string; children: ReactNode }) {
  const { status, token, signOut } = useAuth();
  const labels = text[useLanguage()].destinationPage.favorite;
  const router = useRouter();
  const [savedPlaceId, setSavedPlaceId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageFrom, setMessageFrom] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (status !== "authenticated" || !token) return;

    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setIsLoading(true);
      setLoadError("");
      apiFetch("/api/saved-places", { signal: controller.signal }, token)
        .then(async (response) => {
          if (response.status === 401 || response.status === 403) {
            signOut();
            return;
          }
          if (!response.ok) throw new Error(await getErrorMessage(response, labels.loadError));
          const savedPlaces = (await response.json()) as SavedPlace[];
          setSavedPlaceId(savedPlaces.find((place) => place.destinationId === destinationId)?.id ?? null);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setLoadError(error instanceof Error ? error.message : labels.loadError);
        })
        .finally(() => setIsLoading(false));
    });

    return () => controller.abort();
  }, [destinationId, labels.loadError, signOut, status, token]);

  const value = useMemo<FavoriteState>(() => {
    const loginPath = `/login?returnTo=${encodeURIComponent(`/destinations/${slug}`)}`;

    async function toggle(from: string) {
      if (status === "guest") {
        router.push(loginPath);
        return;
      }
      if (!token || isLoading || isSaving) return;

      setIsSaving(true);
      setMessageFrom(from);
      setMessage("");
      try {
        if (savedPlaceId) {
          const response = await apiFetch(`/api/saved-places/${savedPlaceId}`, { method: "DELETE" }, token);
          if (response.status === 401 || response.status === 403) {
            signOut();
            router.replace(loginPath);
            return;
          }
          if (!response.ok) throw new Error(await getErrorMessage(response, labels.error));
          setSavedPlaceId(null);
          setMessage(labels.removed);
        } else {
          const response = await apiFetch("/api/saved-places", { method: "POST", body: JSON.stringify({ destinationId }) }, token);
          if (response.status === 401 || response.status === 403) {
            signOut();
            router.replace(loginPath);
            return;
          }
          if (!response.ok) throw new Error(await getErrorMessage(response, labels.error));
          const savedPlace = (await response.json()) as SavedPlace;
          setSavedPlaceId(savedPlace.id);
          setMessage(labels.added);
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : labels.error);
      } finally {
        setIsSaving(false);
      }
    }

    return {
      saved: status === "authenticated" && savedPlaceId !== null,
      disabled: status === "checking" || isLoading || isSaving,
      busy: isSaving,
      guest: status === "guest",
      message,
      messageFrom,
      loadError,
      toggle: (from: string) => void toggle(from),
    };
  }, [destinationId, isLoading, isSaving, labels, loadError, message, messageFrom, router, savedPlaceId, signOut, slug, status, token]);

  return <FavoriteContext.Provider value={value}>{children}</FavoriteContext.Provider>;
}

function HeartIcon({ filled }: { filled: boolean }) {
  return <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>;
}

/** Tok pill with a heart: "Sačuvaj", or jade "Sačuvano" once saved. */
export function DestinationFavoriteButton() {
  const favorite = useContext(FavoriteContext);
  const labels = text[useLanguage()].destinationPage.favorite;
  const id = useId();
  if (!favorite) throw new Error("DestinationFavoriteButton must be rendered inside FavoriteDestinationProvider.");

  return <div className={styles.favorite}>
    <button type="button" className={`${favorite.saved ? tok.primary : tok.ghost} ${tok.small}`} aria-pressed={favorite.saved}
      aria-busy={favorite.busy || undefined} disabled={favorite.disabled} title={favorite.guest ? labels.loginRequired : undefined}
      onClick={() => favorite.toggle(id)}>
      <span className={tok.buttonLabel}>{favorite.saved ? labels.saved : labels.save}</span>
      <span className={tok.buttonIcon}><HeartIcon filled={favorite.saved} /></span>
    </button>
    <p className={styles.favoriteStatus} aria-live="polite">{favorite.messageFrom === id ? favorite.message : ""}</p>
    {favorite.loadError ? <p className={styles.favoriteStatus}>{favorite.loadError}</p> : null}
  </div>;
}
