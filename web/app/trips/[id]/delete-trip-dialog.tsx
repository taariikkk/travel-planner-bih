"use client";

import { type RefObject, useId, useRef, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { MagneticButton } from "../../components/tok/magnetic-link";
import { TripDialog } from "../../components/trips/trip-dialog";
import type { TripDetails } from "../../lib/api";
import { text } from "../../lib/i18n";
import { deleteTrip, useSessionExpiry } from "../trip-api";
import styles from "./trip.module.css";

type Props = { trip: TripDetails; open: boolean; onClose(): void; onDeleted(): void };

/** Asks before a trip is deleted for good. Keeping it is the prominent choice and gets the focus. */
export function DeleteTripDialog({ trip, open, onClose, onDeleted }: Props) {
  const titleId = useId();
  /** Also blocks a second click before the button renders as pending. */
  const deletingRef = useRef(false);
  const close = () => { if (!deletingRef.current) onClose(); };

  return (
    <TripDialog open={open} onClose={close} labelledBy={titleId}>
      <Confirmation trip={trip} titleId={titleId} deletingRef={deletingRef} onKeep={close} onDeleted={onDeleted} />
    </TripDialog>
  );
}

type ConfirmationProps = { trip: TripDetails; titleId: string; deletingRef: RefObject<boolean>; onKeep(): void; onDeleted(): void };

function Confirmation({ trip, titleId, deletingRef, onKeep, onDeleted }: ConfirmationProps) {
  const labels = text[useLanguage()].trips.details;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(`/trips/${trip.id}`);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    if (!token || deletingRef.current) return;
    deletingRef.current = true;
    setPending(true);
    setFailed(false);
    const result = await deleteTrip(token, trip.id);
    // A trip that is already gone is as deleted as the traveller wanted it.
    if (result.ok || result.problem.kind === "not-found") return onDeleted();
    if (result.problem.kind === "session") return expireSession();
    deletingRef.current = false;
    setPending(false);
    setFailed(true);
  }

  return (
    <div className={styles.confirmation}>
      <h2 id={titleId}>{labels.deleteTitle(trip.title)}</h2>
      <p>{labels.deleteText}</p>
      <div role="alert">{failed && <p className={styles.confirmationError}>{labels.deleteError}</p>}</div>
      <div className={styles.confirmationActions}>
        <MagneticButton onClick={onKeep}>{labels.keep}</MagneticButton>
        <MagneticButton variant="ghost" pending={pending} onClick={() => void remove()}>{pending ? labels.deleting : labels.deleteConfirm}</MagneticButton>
      </div>
    </div>
  );
}
