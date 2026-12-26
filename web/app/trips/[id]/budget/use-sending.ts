"use client";

import { useRef, useState } from "react";
import type { TripProblem } from "../../../lib/trips";

/** Why a form stays open. `unsure`: the answer was lost, so the expense may have been added. */
export type ChangeProblem = TripProblem | { kind: "unsure" };

/** Sends one change at a time and holds what went wrong with it, for a form in a dialog. */
export function useSending() {
  /** `pending` blocks the next render's press, this one blocks a second press before that render. */
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ChangeProblem["kind"] | null>(null);

  /** The action resolves to null once the form is done, or to what went wrong. */
  async function send(action: () => Promise<ChangeProblem | null>) {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setProblem(null);
    const result = await action();
    // Done, or on the way to login: the form is about to go, so it stays closed to another press.
    if (!result || result.kind === "session") return;
    sending.current = false;
    setPending(false);
    setProblem(result.kind);
  }

  return { pending, problem, send, clearProblem: () => setProblem(null) };
}
