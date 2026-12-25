"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, type RefObject, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { Arrow } from "../../components/tok/arrow";
import { easeOutExpo } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { TripDialog } from "../../components/trips/trip-dialog";
import type { TripSummary } from "../../lib/api";
import { getAuthModeHref } from "../../lib/auth-return-to";
import { text } from "../../lib/i18n";
import { holdsDestination, TRIP_LIMITS, tripChoices } from "../../lib/trips";
import { addTripDestination, useSessionExpiry } from "../../trips/trip-api";
import { dayElementId } from "../../trips/[id]/use-days-on-screen";
import { AddToDay, type PlannedPlace } from "./add-to-day";
import { type PlannedDestination, TripChooser } from "./trip-chooser";
import styles from "./add-to-plan.module.css";

type AddedPlace = { placeId: string; trip: TripSummary; dayNumber: number };
type AddToPlanState = {
  guest: boolean;
  disabled: boolean;
  /** The last place that was put in a day, until something else is added. */
  added: AddedPlace | null;
  /** Without a place it is the destination that is added. */
  open(opener: HTMLElement, place?: PlannedPlace): void;
};

const AddToPlanContext = createContext<AddToPlanState | null>(null);

function useAddToPlan(): AddToPlanState {
  const plan = useContext(AddToPlanContext);
  if (!plan) throw new Error("Adding to a plan must be rendered inside AddToPlanProvider.");
  return plan;
}

/**
 * One dialog for every "Dodaj u plan" and "Dodaj u dan" button on the page. Guests go to login and come back here;
 * everyone else stays on the page after adding.
 */
export function AddToPlanProvider({ children, ...destination }: PlannedDestination & { children: ReactNode }) {
  const { status } = useAuth();
  const labels = text[useLanguage()].trips;
  const router = useRouter();
  const reduce = useReducedMotion();
  const titleId = useId();
  const [adding, setAdding] = useState<"destination" | PlannedPlace | null>(null);
  const [savedTrip, setSavedTrip] = useState<TripSummary | null>(null);
  const [added, setAdded] = useState<AddedPlace | null>(null);
  /** The trip of the last place, also once its message is gone. */
  const [lastTrip, setLastTrip] = useState<TripSummary | null>(null);
  /** Set while a trip is being saved: the dialog stays, and no second request starts. */
  const busyRef = useRef(false);
  const openerRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const pagePath = `/destinations/${destination.slug}`;

  const value = useMemo<AddToPlanState>(() => ({
    guest: status === "guest",
    disabled: status === "checking",
    added,
    open(opener, place) {
      if (status === "guest") {
        router.push(getAuthModeHref("/login", pagePath));
        return;
      }
      openerRef.current = opener;
      setSavedTrip(null);
      setAdded(null);
      setAdding(place ?? "destination");
    },
  }), [added, pagePath, router, status]);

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
    if (!busyRef.current) setAdding(null);
  }

  return (
    <AddToPlanContext.Provider value={value}>
      {children}
      <TripDialog open={adding !== null} onClose={close} labelledBy={titleId}>
        {adding === "destination" ? (
          <AddDestination
            destination={destination} titleId={titleId} busyRef={busyRef} onClose={close}
            onSaved={(trip) => { setAdding(null); setSavedTrip(trip); }}
          />
        ) : adding && (
          <AddToDay
            place={adding} destination={destination} lastTrip={lastTrip} titleId={titleId} busyRef={busyRef} onClose={close}
            onAdded={(trip, dayNumber) => { setAdding(null); setLastTrip(trip); setAdded({ placeId: adding.id, trip, dayNumber }); }}
          />
        )}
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

/** Tok pill that opens the shared dialog for the destination of the page. */
export function AddToPlanButton() {
  const labels = text[useLanguage()].trips.add;
  return <AddButton label={labels.button} loginRequired={labels.loginRequired} />;
}

/** The same for one place of the destination. */
export function AddToDayButton({ place }: { place: PlannedPlace }) {
  const labels = text[useLanguage()].trips.add;
  return <AddButton place={place} label={labels.dayButton} loginRequired={labels.dayLoginRequired} />;
}

function AddButton({ place, label, loginRequired }: { place?: PlannedPlace; label: string; loginRequired: string }) {
  const plan = useAddToPlan();
  return (
    <button
      type="button" className={`${tok.ghost} ${tok.small}`} disabled={plan.disabled} aria-haspopup={plan.guest ? undefined : "dialog"}
      title={plan.guest ? loginRequired : undefined} onClick={(event) => plan.open(event.currentTarget, place && { id: place.id, name: place.name })}
    >
      <span className={tok.buttonLabel}>{label}</span>
      <span className={tok.buttonIcon}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
    </button>
  );
}

/** Where the place went. It stands beside the place: the page's own message is behind the places on the whole screen. */
export function AddedToDay({ placeId }: { placeId: string }) {
  const labels = text[useLanguage()].trips.add;
  const { added } = useAddToPlan();
  return (
    <p role="status" className={styles.added}>
      {added?.placeId === placeId && (
        <>
          <span>{labels.dayDone(added.trip.title, added.dayNumber)}</span>
          <Link href={`/trips/${added.trip.id}#${dayElementId(added.dayNumber)}`} className={styles.noticeLink}>{labels.open}<Arrow size={16} /></Link>
        </>
      )}
    </p>
  );
}

type DestinationProps = {
  destination: PlannedDestination;
  titleId: string;
  busyRef: RefObject<boolean>;
  onClose(): void;
  onSaved(trip: TripSummary): void;
};

function AddDestination({ destination, titleId, busyRef, onClose, onSaved }: DestinationProps) {
  const labels = text[useLanguage()].trips;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(`/destinations/${destination.slug}`);

  async function add(trip: TripSummary): Promise<string | null> {
    if (!token) return null;
    const result = await addTripDestination(token, trip.id, destination.id);
    if (result.ok) {
      onSaved(result.data);
      return null;
    }
    switch (result.problem.kind) {
      case "session": expireSession(); return null;
      case "destination-limit": return labels.form.destinationLimit(TRIP_LIMITS.destinations);
      case "destination-not-found": return labels.add.notPlannable;
      case "not-found": return labels.add.gone;
      default: return labels.add.error;
    }
  }

  return (
    <TripChooser
      title={labels.add.title(destination.name)} titleId={titleId} destination={destination} busyRef={busyRef}
      choose={(trips, today) => tripChoices(trips, destination.id, today)} onPick={add} onCreated={onSaved} onClose={onClose}
    />
  );
}
