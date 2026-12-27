"use client";

import { useRouter } from "next/navigation";
import { useId, useRef } from "react";
import { TripDialog } from "../components/trips/trip-dialog";
import { TripForm } from "../components/trips/trip-form";
import type { TripRequest } from "../lib/api";
import type { TripFormState, TripProblem } from "../lib/trips";
import { createTrip } from "../trips/trip-api";

type Props = { token: string; initial: TripFormState; onClose(): void; onSessionExpired(): void };

/** The form of a new trip with what the search already knows, and then its page. */
export function NewTrip({ token, initial, onClose, onSessionExpired }: Props) {
  const router = useRouter();
  const titleId = useId();
  /** The dialog stays while the trip is being made, and until its page takes over. */
  const saving = useRef(false);

  async function create(request: TripRequest): Promise<TripProblem | null> {
    saving.current = true;
    const result = await createTrip(token, request);
    if (result.ok) {
      router.push(`/trips/${result.data.id}`);
      return null;
    }
    saving.current = false;
    if (result.problem.kind === "session") onSessionExpired();
    return result.problem;
  }

  function close() {
    if (!saving.current) onClose();
  }

  return (
    <TripDialog open onClose={close} labelledBy={titleId}>
      <TripForm initial={initial} titleId={titleId} submit={create} onCancel={close} />
    </TripDialog>
  );
}
