"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, type RefObject, useContext, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { Arrow } from "../../components/tok/arrow";
import { MagneticButton } from "../../components/tok/magnetic-link";
import { easeOutExpo } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { TripDialog } from "../../components/trips/trip-dialog";
import { TripForm } from "../../components/trips/trip-form";
import type { TripRequest, TripSummary } from "../../lib/api";
import { getAuthModeHref } from "../../lib/auth-return-to";
import { formatTripDates, text } from "../../lib/i18n";
import { draftFromDestination, holdsDestination, localToday, TRIP_LIMITS, type TripChoice, tripChoices, type TripProblem } from "../../lib/trips";
import { addTripDestination, createTrip, listTrips, useSessionExpiry } from "../../trips/trip-api";
import styles from "./add-to-plan.module.css";

type Destination = { id: string; slug: string; name: string; suggestedStayMinDays: number; suggestedStayRecommendedDays?: number | null };
type SavedTrip = Pick<TripSummary, "id" | "title" | "destinations">;
type AddToPlanState = { guest: boolean; disabled: boolean; open(opener: HTMLElement): void };

const AddToPlanContext = createContext<AddToPlanState | null>(null);

/**
 * One dialog and one outcome message for every "Dodaj u plan" button on the page. Guests go to login and
 * come back here; everyone else stays on the page after adding.
 */
export function AddToPlanProvider({ children, ...destination }: Destination & { children: ReactNode }) {
  const { status } = useAuth();
  const labels = text[useLanguage()].trips;
  const router = useRouter();
  const reduce = useReducedMotion();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [savedTrip, setSavedTrip] = useState<SavedTrip | null>(null);
  /** Set while a trip is being saved: the dialog stays, and no second request starts. */
  const busyRef = useRef(false);
  const openerRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const pagePath = `/destinations/${destination.slug}`;

  const value = useMemo<AddToPlanState>(() => ({
    guest: status === "guest",
    disabled: status === "checking",
    open(opener) {
      if (status === "guest") {
        router.push(getAuthModeHref("/login", pagePath));
        return;
      }
      openerRef.current = opener;
      setSavedTrip(null);
      setOpen(true);
    },
  }), [pagePath, router, status]);

  // The closing dialog gives the focus back to its button first; the message is far from it in the tab order,
  // so the focus moves on to the message, and returns to the button when the message is closed.
  useEffect(() => {
    if (savedTrip) noticeRef.current?.focus({ preventScroll: true });
  }, [savedTrip]);

  function closeNotice() {
    setSavedTrip(null);
    openerRef.current?.focus({ preventScroll: true });
  }

  function close() {
    if (!busyRef.current) setOpen(false);
  }

  function onSaved(trip: SavedTrip) {
    busyRef.current = false;
    setOpen(false);
    setSavedTrip(trip);
  }

  return (
    <AddToPlanContext.Provider value={value}>
      {children}
      <TripDialog open={open} onClose={close} labelledBy={titleId}>
        <TripChooser destination={destination} titleId={titleId} busyRef={busyRef} onClose={close} onSaved={onSaved} />
      </TripDialog>
      {/* Stays until closed: it holds a link, and a message that leaves by itself is easy to miss. */}
      <div role="status" className={styles.notice}>
        {savedTrip && (
          <motion.div
            ref={noticeRef} role="group" tabIndex={-1} aria-labelledby={`${titleId}-added`}
            className={styles.noticeBar}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0.18 : 0.5, ease: easeOutExpo }}
          >
            {/* The destination can be taken out of a new trip before it is created. */}
            <p id={`${titleId}-added`}>{(holdsDestination(savedTrip, destination.id) ? labels.add.done : labels.add.created)(savedTrip.title)}</p>
            <Link href={`/trips/${savedTrip.id}`} className={styles.noticeLink}>{labels.add.open}<Arrow size={16} /></Link>
            <button type="button" className={styles.noticeClose} aria-label={labels.form.close} onClick={closeNotice}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </motion.div>
        )}
      </div>
    </AddToPlanContext.Provider>
  );
}

/** Tok pill that opens the shared dialog. */
export function AddToPlanButton() {
  const plan = useContext(AddToPlanContext);
  const labels = text[useLanguage()].trips.add;
  if (!plan) throw new Error("AddToPlanButton must be rendered inside AddToPlanProvider.");

  return (
    <button
      type="button" className={`${tok.ghost} ${tok.small}`} disabled={plan.disabled} aria-haspopup={plan.guest ? undefined : "dialog"}
      title={plan.guest ? labels.loginRequired : undefined} onClick={(event) => plan.open(event.currentTarget)}
    >
      <span className={tok.buttonLabel}>{labels.button}</span>
      <span className={tok.buttonIcon}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
    </button>
  );
}

type ChooserProps = {
  destination: Destination;
  titleId: string;
  busyRef: RefObject<boolean>;
  onClose(): void;
  onSaved(trip: SavedTrip): void;
};
type Load = { status: "loading" | "error" } | { status: "ready"; choices: TripChoice[] };

/** Pick one of the trips ahead, or start a new one; with no trip to pick it is the new-trip form at once. */
function TripChooser({ destination, titleId, busyRef, onClose, onSaved }: ChooserProps) {
  const language = useLanguage();
  const labels = text[language].trips;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(`/destinations/${destination.slug}`);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [creating, setCreating] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const onSessionExpired = useEffectEvent(expireSession);
  const choices = load.status === "ready" ? load.choices : [];
  const view = load.status !== "ready" ? load.status : creating || choices.length === 0 ? "form" : "list";

  useEffect(() => {
    // Another request on the page found the session expired and signed out; nothing here can load or save.
    if (!token) return onSessionExpired();
    const controller = new AbortController();
    listTrips(token, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        if (result.ok) setLoad({ status: "ready", choices: tripChoices(result.data, destination.id, localToday(new Date())) });
        else if (result.problem.kind === "session") onSessionExpired();
        else setLoad({ status: "error" });
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) throw reason;
      });
    return () => controller.abort();
  }, [attempt, destination.id, token]);

  // Each view replaces the one that had the focus, so it moves to the new heading.
  useEffect(() => {
    if (view !== "loading") document.getElementById(titleId)?.focus();
  }, [titleId, view]);

  async function add(trip: TripSummary) {
    if (!token || busyRef.current) return;
    busyRef.current = true;
    setAddingId(trip.id);
    setError("");
    const result = await addTripDestination(token, trip.id, destination.id);
    if (result.ok) return onSaved(result.data);
    busyRef.current = false;
    if (result.problem.kind === "session") return expireSession();
    setAddingId(null);
    const { kind } = result.problem;
    if (kind === "destination-limit") setError(labels.form.destinationLimit(TRIP_LIMITS.destinations));
    else if (kind === "destination-not-found") setError(labels.add.notPlannable);
    else setError(kind === "not-found" ? labels.add.gone : labels.add.error);
  }

  async function create(request: TripRequest): Promise<TripProblem | null> {
    if (!token) return { kind: "session" };
    busyRef.current = true;
    const result = await createTrip(token, request);
    if (result.ok) {
      onSaved(result.data);
      return null;
    }
    busyRef.current = false;
    if (result.problem.kind === "session") expireSession();
    return result.problem;
  }

  if (view === "form") {
    return (
      <TripForm
        initial={draftFromDestination(destination)} titleId={titleId} submit={create}
        onCancel={choices.length > 0 ? () => setCreating(false) : onClose}
      />
    );
  }

  return (
    <div className={styles.chooser}>
      <h2 id={titleId} tabIndex={-1} className={styles.title}>{labels.add.title(destination.name)}</h2>
      {view === "loading" && <p role="status" className={styles.text}>{labels.loading}</p>}
      {view === "error" && (
        <>
          <p role="alert" className={styles.text}>{labels.loadError}</p>
          <div>
            <MagneticButton variant="ghost" pending={retrying} onClick={() => { setRetrying(true); setAttempt((current) => current + 1); }}>
              {labels.retry}
            </MagneticButton>
          </div>
        </>
      )}
      {view === "list" && (
        <>
          <ul className={styles.trips}>
            {choices.map(({ trip, state }) => {
              const copy = (
                <span className={styles.tripCopy}>
                  <span className={styles.tripTitle}>{trip.title}</span>
                  <span className={styles.tripDates}>{formatTripDates(trip.startDate, trip.endDate, trip.dayCount, language)}</span>
                </span>
              );
              return (
                <li key={trip.id}>
                  {state === "added" ? (
                    <Link href={`/trips/${trip.id}`} className={styles.trip}>{copy}<span className={styles.tripState}>{labels.add.added}</span></Link>
                  ) : state === "full" ? (
                    <div className={styles.trip} data-full="">{copy}<span className={styles.tripState}>{labels.add.full(TRIP_LIMITS.destinations)}</span></div>
                  ) : (
                    <button type="button" className={styles.trip} aria-busy={addingId === trip.id || undefined} onClick={() => void add(trip)}>
                      {copy}
                      {addingId === trip.id && <span className={styles.tripState}>{labels.add.adding}</span>}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div role="alert">{error && <p className={styles.error}>{error}</p>}</div>
          <div className={styles.actions}>
            <MagneticButton variant="ghost" onClick={() => { if (!busyRef.current) { setError(""); setCreating(true); } }}>{labels.newTrip}</MagneticButton>
          </div>
        </>
      )}
    </div>
  );
}
