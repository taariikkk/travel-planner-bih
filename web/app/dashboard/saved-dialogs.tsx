"use client";

import { useId, useRef } from "react";
import { AddToDay } from "../components/trips/add-to-day";
import { AddToPlan } from "../components/trips/add-to-plan";
import { TripDialog } from "../components/trips/trip-dialog";
import type { TripDetails } from "../lib/api";
import type { DateChoice } from "../lib/calendar";
import type { SavedSpot, SavedTown } from "../lib/dashboard";
import { draftFromSearch, emptyTripForm } from "../lib/trips";

export type SavedAction = { kind: "plan"; town: SavedTown } | { kind: "day"; spot: SavedSpot };

type Props = {
  action: SavedAction;
  /** The dates of the search, if there are any: a new trip starts with them. */
  when: DateChoice;
  /** The trip on the screen, where a place most likely goes. */
  open: TripDetails | null;
  onClose(): void;
  onPlanned(town: SavedTown, trip: TripDetails): void;
  onPlaced(trip: TripDetails, dayNumber: number, itemId: string | null, name: string): void;
};

/** The same questions as on the page of a destination, for what is on the list. */
export function SavedDialogs({ action, when, open, onClose, onPlanned, onPlaced }: Props) {
  const titleId = useId();
  /** The dialog stays while something is being saved. */
  const busyRef = useRef(false);
  const close = () => { if (!busyRef.current) onClose(); };
  const { destination } = action.kind === "plan" ? action.town : action.spot;
  const shared = { returnTo: "/dashboard", initial: destination ? draftFromSearch(destination, when) : emptyTripForm(), titleId, busyRef, onClose: close };

  return (
    <TripDialog open onClose={close} labelledBy={titleId}>
      {action.kind === "plan"
        ? <AddToPlan {...shared} destination={action.town.destination} onSaved={(trip) => onPlanned(action.town, trip)} />
        : <AddToDay {...shared} place={action.spot.place} lastTrip={open} onAdded={(trip, dayNumber, itemId) => onPlaced(trip, dayNumber, itemId, action.spot.place.name)} />}
    </TripDialog>
  );
}
