"use client";

import { type RefObject, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { ShareLink, TripSummary } from "../../lib/api";
import { text } from "../../lib/i18n";
import { shareUrl } from "../../lib/shared-trip";
import { FormProblem } from "../../trips/[id]/budget/form-problem";
import { createShareLink, getShareLink, removeShareLink, type TripResult } from "../../trips/trip-api";
import { useLanguage } from "../language-provider";
import { MagneticButton } from "../tok/magnetic-link";
import styles from "./share-dialog.module.css";
import { TripDialog } from "./trip-dialog";
import form from "./trip-form.module.css";

const COPIED_MS = 2200;

type Props = {
  trip: Pick<TripSummary, "id" | "title">;
  token: string;
  open: boolean;
  onClose(): void;
  /** The trip was deleted in the meantime. */
  onGone?(): void;
  onSessionExpired(): void;
};

/** The link of a trip: made only when asked for, copied, seen as others see it, and turned off for good. */
export function ShareDialog({ open, onClose, ...props }: Props) {
  const titleId = useId();
  /** The dialog stays while the link is being changed, so nobody leaves without knowing whether it still works. */
  const workingRef = useRef(false);
  return (
    <TripDialog open={open} onClose={() => { if (!workingRef.current) onClose(); }} labelledBy={titleId}>
      <Share {...props} titleId={titleId} workingRef={workingRef} />
    </TripDialog>
  );
}

type Load = "loading" | "error" | "gone" | { link: ShareLink | null };
type Focus = "title" | "link" | "turnOff";

function Share({ trip, token, titleId, workingRef, onGone, onSessionExpired }: Omit<Props, "open" | "onClose"> & { titleId: string; workingRef: RefObject<boolean> }) {
  const labels = text[useLanguage()].trips.share;
  const [load, setLoad] = useState<Load>("loading");
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The link was turned off a moment ago. */
  const [turnedOff, setTurnedOff] = useState(false);

  const title = useRef<HTMLHeadingElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const turnOff = useRef<HTMLButtonElement>(null);
  // While the link is being checked there is nothing to press but the cross, so the dialog opens on its heading. React
  // does not write this attribute, and this runs before the dialog looks for it.
  useEffect(() => title.current?.setAttribute("autofocus", ""), []);
  /** What was pressed is gone after the change, so the focus goes on to what came instead. */
  const next = useRef<Focus | null>(null);
  useEffect(() => {
    const wanted = next.current;
    next.current = null;
    if (wanted === "title") title.current?.focus();
    if (wanted === "turnOff") turnOff.current?.focus();
    if (wanted !== "link") return;
    address.current?.focus();
    address.current?.select();
  });

  /** What every answer has in common. True when there is nothing left to say here. */
  const failed = (result: TripResult<unknown>): boolean => {
    if (result.ok) return false;
    if (result.problem.kind === "session") onSessionExpired();
    else if (result.problem.kind === "not-found") {
      setAsking(false);
      setLoad("gone");
      onGone?.();
    } else return false;
    return true;
  };

  const show = useEffectEvent((result: TripResult<ShareLink | null>) => {
    if (!failed(result)) setLoad(result.ok ? { link: result.data } : "error");
  });
  useEffect(() => {
    const controller = new AbortController();
    getShareLink(token, trip.id, controller.signal)
      .then((result) => { if (!controller.signal.aborted) show(result); })
      .catch((error: unknown) => { if (!controller.signal.aborted) throw error; });
    return () => controller.abort();
  }, [attempt, token, trip.id]);

  async function change<T>(send: () => Promise<TripResult<T>>, onDone: (data: T) => void, message: string) {
    if (workingRef.current) return;
    workingRef.current = true;
    setPending(true);
    setProblem(null);
    const result = await send();
    workingRef.current = false;
    setPending(false);
    if (result.ok) onDone(result.data);
    else if (failed(result)) next.current = "title";
    else setProblem(message);
  }

  const create = () => change(() => createShareLink(token, trip.id), (link) => {
    next.current = "link";
    setTurnedOff(false);
    setLoad({ link });
  }, labels.createError);

  const remove = () => change(() => removeShareLink(token, trip.id), () => {
    next.current = "title";
    setAsking(false);
    setTurnedOff(true);
    setLoad({ link: null });
  }, labels.turnOffError);

  function reload() {
    next.current = "title";
    setLoad("loading");
    setAttempt((current) => current + 1);
  }

  function ask(on: boolean) {
    if (pending) return;
    next.current = on ? "title" : "turnOff";
    // Turning it off got no answer, so nobody here knows whether the link still works.
    if (!on && problem) reload();
    setProblem(null);
    setAsking(on);
  }

  if (asking) {
    return (
      <div className={form.form}>
        <h2 ref={title} id={titleId} tabIndex={-1} aria-describedby={`${titleId}-question`} className={form.title}>{labels.turnOffTitle}</h2>
        <p id={`${titleId}-question`} className={form.warning}>{labels.turnOffText}</p>
        <FormProblem text={problem} />
        <div className={form.actions}>
          {/* Keeping it is the prominent choice, as when a trip is deleted. */}
          <MagneticButton onClick={() => ask(false)}>{labels.keep}</MagneticButton>
          <MagneticButton variant="ghost" pending={pending} onClick={() => void remove()}>{pending ? labels.turningOff : labels.turnOff}</MagneticButton>
        </div>
      </div>
    );
  }

  const link = typeof load === "object" ? load.link : null;
  return (
    <div className={form.form}>
      <div className={styles.head}>
        <h2 ref={title} id={titleId} tabIndex={-1} className={form.title}>{labels.title}</h2>
        {load !== "gone" && <p className={form.warning}>{labels.lead}</p>}
        <p role="status" className={styles.status}>{load === "loading" ? labels.loading : turnedOff && !link ? labels.turnedOff : ""}</p>
      </div>

      {link && <Address link={link} title={trip.title} input={address} />}
      {typeof load === "object" && (
        <div className={styles.sees}>
          <Seen {...labels.visible} />
          <Seen {...labels.hidden} />
        </div>
      )}

      <FormProblem text={load === "gone" ? labels.gone : load === "error" ? labels.loadError : problem} />
      {load === "error" && (
        <div className={form.actions}>
          <MagneticButton variant="ghost" onClick={reload}>{labels.retry}</MagneticButton>
        </div>
      )}
      {typeof load === "object" && (
        <div className={form.actions}>
          {link ? (
            <>
              {/* Without the opener the new tab has no session either, so it shows exactly what a recipient sees. */}
              <a className={styles.link} href={shareUrl("", link.token)} target="_blank" rel="noopener noreferrer">{labels.preview}</a>
              <button ref={turnOff} type="button" className={form.quiet} onClick={() => ask(true)}>{labels.turnOff}</button>
            </>
          ) : <MagneticButton pending={pending} onClick={() => void create()}>{pending ? labels.creating : labels.create}</MagneticButton>}
        </div>
      )}
    </div>
  );
}

function Seen({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}

/** The address itself, which can always be selected by hand, and the ways to pass it on. */
function Address({ link, title, input }: { link: ShareLink; title: string; input: RefObject<HTMLInputElement | null> }) {
  const labels = text[useLanguage()].trips.share;
  const [copy, setCopy] = useState<"done" | "failed" | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // The dialog opens only by a click, so there always is a window here.
  const url = shareUrl(window.location.origin, link.token);
  const canSend = typeof navigator.share === "function";

  async function copyLink() {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(url);
      setCopy("done");
      timer.current = window.setTimeout(() => setCopy(null), COPIED_MS);
    } catch {
      setCopy("failed");
      input.current?.focus();
      input.current?.select();
    }
  }

  async function sendLink() {
    try {
      await navigator.share({ title, url });
    } catch {
      // Closed without choosing anybody; the link is still here to copy.
    }
  }

  return (
    <div className={styles.address}>
      <div className={styles.box}>
        <div className={form.control}>
          <input ref={input} readOnly value={url} aria-label={labels.link} onFocus={(event) => event.currentTarget.select()} />
        </div>
        <MagneticButton done={copy === "done"} onClick={() => void copyLink()}>{copy === "done" ? labels.copied : labels.copy}</MagneticButton>
      </div>
      {canSend && <button type="button" className={styles.link} onClick={() => void sendLink()}>{labels.send}</button>}
      <p role="status" className={styles.status}>{copy === "done" ? labels.copiedStatus : copy === "failed" ? labels.copyFailed : ""}</p>
    </div>
  );
}
