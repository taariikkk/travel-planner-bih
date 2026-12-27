"use client";

import type { RefObject } from "react";
import type { TripDetails, TripSummary } from "../../lib/api";
import { text } from "../../lib/i18n";
import { TRIP_LIMITS, tripChoices, type TripFormState } from "../../lib/trips";
import { addTripDestination, useSessionExpiry } from "../../trips/trip-api";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../language-provider";
import { TripChooser } from "./trip-chooser";

type Props = {
  destination: { id: string; name: string };
  /** The page to come back to after a login. */
  returnTo: string;
  /** What a new trip starts with. */
  initial: TripFormState;
  titleId: string;
  busyRef: RefObject<boolean>;
  onClose(): void;
  onSaved(trip: TripDetails): void;
};

/** Puts a destination into one of the trips ahead, or starts a new trip with it. */
export function AddToPlan({ destination, returnTo, initial, titleId, busyRef, onClose, onSaved }: Props) {
  const labels = text[useLanguage()].trips;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(returnTo);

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
      title={labels.add.title(destination.name)} titleId={titleId} returnTo={returnTo} initial={initial} busyRef={busyRef}
      choose={(trips, today) => tripChoices(trips, destination.id, today)} onPick={add} onCreated={onSaved} onClose={onClose}
    />
  );
}
