"use client";

import { useId, useRef } from "react";
import type { TripDetails, TripRequest } from "../../lib/api";
import { type RemovedDays, saveTripEdit, type TripFormProblem } from "../../lib/trips";
import { getTrip, updateTrip } from "../../trips/trip-api";
import { TripDialog } from "./trip-dialog";
import { TripForm } from "./trip-form";

type Props = {
  trip: TripDetails;
  token: string;
  open: boolean;
  onClose(): void;
  /** What has to reach the server first. The form reads and replaces the whole trip. */
  beforeSave?(): Promise<unknown>;
  onSaved(trip: TripDetails): void;
  onSessionExpired(): void;
};

/** The form of a trip that exists. A failure leaves it open with what was typed. */
export function TripEditDialog({ trip, token, open, onClose, beforeSave, onSaved, onSessionExpired }: Props) {
  const titleId = useId();
  /** The dialog stays while changes are being saved, so their outcome is never lost. */
  const saving = useRef(false);

  async function save(request: TripRequest, confirmed: RemovedDays | null): Promise<TripFormProblem | null> {
    saving.current = true;
    let saved: TripDetails | null = null;
    await beforeSave?.();
    const failure = await saveTripEdit(request, confirmed, {
      async save(checked) {
        const result = await updateTrip(token, trip.id, checked);
        if (!result.ok) return result.problem;
        saved = result.data;
        return null;
      },
      reload: () => getTrip(token, trip.id),
    });
    saving.current = false;
    if (saved) onSaved(saved);
    else if (failure?.kind === "session") onSessionExpired();
    return failure;
  }

  function close() {
    if (!saving.current) onClose();
  }

  return (
    <TripDialog open={open} onClose={close} labelledBy={titleId}>
      <TripForm trip={trip} titleId={titleId} submit={save} onCancel={close} />
    </TripDialog>
  );
}
