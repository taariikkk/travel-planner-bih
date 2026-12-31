"use client";

import { useRouter } from "next/navigation";
import { type CSSProperties, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ExpenseForm } from "../components/budget/expense-form";
import { PlanForm } from "../components/budget/plan-form";
import { useShowEur } from "../components/budget/use-show-eur";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import tok from "../components/tok/tok.module.css";
import { useMedia } from "../dashboard/use-media";
import type { Expense, ExpenseCategory, ExpenseRequest } from "../lib/api";
import { budgetFigure, type ChangeProblem, todayIn } from "../lib/budget";
import { listHeight, rowHeights, scrollToRow } from "../lib/budget-rows";
import { scrollToShow, WIDE_QUERY } from "../lib/budget-scene";
import type { BudgetStore, ChangeResult } from "../lib/budget-store";
import { tripTiming } from "../lib/dashboard";
import { formatAmount, text } from "../lib/i18n";
import { ItineraryIcon } from "../trips/[id]/itinerary-icon";
import { AllTogether } from "./all-budgets";
import { BeforeChange } from "./before-change";
import { type BudgetDrawing, createBudgetDrawing } from "./budget-drawing";
import { BudgetMessage } from "./budget-message";
import { BudgetNumber, BudgetPour } from "./budget-number";
import { BackToBudgets, budgetNote, BudgetTitle, UnderNumber } from "./budget-words";
import styles from "./budget.module.css";
import { type BandActions, CategoryBands } from "./category-bands";
import { ExpenseDays } from "./expense-days";
import { createPhotosDrawing, type PhotosDrawing } from "./photos-drawing";
import { PlanSheet } from "./plan-sheet";
import { type RowTrip, TripName, TripRows } from "./trip-rows";

const STILL_QUERY = "(prefers-reduced-motion: reduce)";
/** By then a band has opened far enough for the page to move to it. */
const REACH_MS = 240;
/** And by then the number is back on a phone, so that the money can be seen leaving it. */
const RETURN_MS = 380;

type Form = { key: number } & ({ kind: "plan" } | { kind: "expense"; expense?: Expense; category: ExpenseCategory });
type NewForm = { kind: "plan" } | { kind: "expense"; expense?: Expense; category: ExpenseCategory };
type PageProps = {
  /** The budget that is shown: that of the trip in the address, or of the one chosen among all. */
  store: BudgetStore;
  /** The budget that the last message is about. That can be one whose page was left before its change was saved. */
  teller: BudgetStore;
  /** Every trip that is known, in its order. */
  trips: readonly RowTrip[];
  /** Whether the trip has the page for itself. */
  opened: boolean;
  today: string;
  onPoint(tripId: string): void;
  onSessionExpired(): void;
};

/**
 * The page of all budgets and that of one trip. They are one component, so that the photo, the number and the bands are
 * the same elements on both, and only move when the address changes.
 */
export function BudgetPage({ store, teller, trips, opened, today: now, onPoint, onSessionExpired }: PageProps) {
  const language = useLanguage();
  const router = useRouter();
  const labels = text[language].budget;
  const wide = useMedia(WIDE_QUERY);
  const still = useMedia(STILL_QUERY);
  const [showEur, setShowEur] = useShowEur();
  const { budget, sending, movement, problem } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const told = useSyncExternalStore(teller.subscribe, teller.getSnapshot, teller.getSnapshot);
  const id = budget.tripId;
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const onFail = useCallback((src: string) => setFailed((known) => new Set(known).add(src)), []);

  /** The band whose expenses are shown. It opens again when a form that took its place is closed. */
  const [openBand, setOpenBand] = useState<ExpenseCategory | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  /** The amount that is being written, of a new expense or of the plan. */
  const [draftKm, setDraftKm] = useState<number | null>(null);
  /** Moves between the bands, so everything that is written in the form moves with it. */
  const [host] = useState(() => document.createElement("div"));

  /** Money that is on its way into a band shows once it is there. */
  const [shown, setShown] = useState(budget);
  const other = shown.tripId !== id;
  if (shown !== budget && (other || movement?.direction !== "in")) setShown(budget);
  // What was open belongs to the trip that was shown before.
  if (other) {
    setOpenBand(null);
    setForm(null);
    setDraftKm(null);
  }

  const { tripId, startDate, endDate, totalKm, byCategory } = shown;
  const timing = useMemo(() => tripTiming({ startDate, endDate }, now), [startDate, endDate, now]);
  const today = todayIn(timing);
  const planning = form?.kind === "plan";
  const plannedKm = planning && draftKm !== null ? draftKm : shown.plannedKm;
  const figure = budgetFigure(plannedKm, totalKm);

  /* ---------- The drawing ---------- */

  const scene = useRef<HTMLDivElement>(null);
  const drawing = useRef<BudgetDrawing | null>(null);
  const photos = useRef<PhotosDrawing | null>(null);
  /** How far the list of all budgets was scrolled when one of them was opened. */
  const listScroll = useRef(0);
  /** The trip whose page is open, or was the last one. On a phone the list then shows another one on top. */
  const openedTrip = useRef(id);
  /** Whether the next expense that is saved takes the page back to the number. */
  const backToNumber = useRef(false);
  const writingIn = form?.kind === "expense" ? form.category : null;
  const ghostKm = form?.kind === "expense" && !form.expense ? draftKm : null;

  useLayoutEffect(() => {
    if (!scene.current) return;
    const made = [createBudgetDrawing(scene.current, { still }), createPhotosDrawing(scene.current, { still })] as const;
    [drawing.current, photos.current] = made;
    return () => {
      drawing.current = null;
      photos.current = null;
      for (const one of made) one.destroy();
    };
  }, [still]);
  /** The address changes, and this is the last moment at which everything still stands in its old place. */
  function leavePage() {
    if (opened) listScroll.current = window.scrollY;
    drawing.current?.leave();
    photos.current?.leave();
  }
  const turnPage = useEffectEvent(() => {
    const list = scene.current?.querySelector('[data-part="rows"]');
    const placeOf = (tripId: string) => trips.findIndex((trip) => trip.tripId === tripId);
    const index = placeOf(openedTrip.current);
    if (opened || !list || index < 0) return window.scrollTo({ top: 0, behavior: "instant" });
    const top = list.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: scrollToRow({ top, heights: rowHeights(trips.length, placeOf(id), wide), index, last: listScroll.current, screen: window.innerHeight, wide }), behavior: "instant" });
  });
  useLayoutEffect(() => {
    if (opened) openedTrip.current = id;
  }, [opened, id]);
  const page = useRef(opened);
  useLayoutEffect(() => {
    if (page.current === opened) return;
    page.current = opened;
    turnPage();
  }, [opened]);
  useLayoutEffect(() => {
    photos.current?.show({ open: opened ? id : null, chosen: id });
  }, [still, opened, id, trips, language, showEur, wide]);
  useLayoutEffect(() => {
    drawing.current?.show({ tripId, figure: budgetFigure(plannedKm, totalKm), plannedKm, byCategory, write: (km) => formatAmount(km, language, "always") });
  }, [still, opened, tripId, plannedKm, totalKm, byCategory, language, showEur, wide]);
  useLayoutEffect(() => {
    drawing.current?.draft(writingIn && ghostKm !== null ? { category: writingIn, amountKm: ghostKm } : null);
  }, [still, writingIn, ghostKm]);
  /** Moves the page back to the number if the form on a phone has pushed it out of sight, and says how long that takes. */
  const returnToNumber = useEffectEvent((): number => {
    const top = backToNumber.current && !wide ? drawing.current?.placeOf(null).top ?? 0 : 0;
    backToNumber.current = false;
    if (top >= 0) return 0;
    window.scrollBy({ top: scrollToShow({ top, bottom: top, screen: window.innerHeight, wide }), behavior: still ? "auto" : "smooth" });
    return still ? 0 : RETURN_MS;
  });
  useLayoutEffect(() => {
    if (!movement) return;
    const land = () => store.land(movement.id);
    const wait = returnToNumber();
    if (wait === 0) return drawing.current?.pour(movement, land);
    const timer = window.setTimeout(() => drawing.current?.pour(movement, land), wait);
    return () => window.clearTimeout(timer);
  }, [store, movement]);
  useEffect(() => store.watch(), [store]);
  useLayoutEffect(() => {
    drawing.current?.resize();
  }, [openBand, writingIn, planning]);

  /** The message stands under the number for as long as that can be seen, and at the foot of the screen otherwise. */
  const under = useRef<HTMLDivElement>(null);
  const [underSeen, setUnderSeen] = useState(true);
  const sayBelow = wide && underSeen;
  useEffect(() => {
    if (!under.current) return;
    const observer = new IntersectionObserver(([entry]) => setUnderSeen(entry.isIntersecting), { rootMargin: "-70px 0px 0px" });
    observer.observe(under.current);
    return () => observer.disconnect();
  }, []);

  // The link that led here is gone, so the focus goes on with the page: to its title, or back to the trip in the list.
  const fromList = useRef(false);
  const focusedPage = useRef(opened);
  useEffect(() => {
    if (focusedPage.current === opened) return;
    focusedPage.current = opened;
    fromList.current = opened;
    const focused = document.activeElement;
    if (focused && focused !== document.body && !focused.closest("[inert]")) return;
    scene.current?.querySelector<HTMLElement>(opened ? '[data-part="title"]' : `[data-trip="${openedTrip.current}"] [data-part="link"]`)?.focus({ preventScroll: true });
  }, [opened, id]);

  /* ---------- What was spent ---------- */

  const expire = useEffectEvent(onSessionExpired);
  useEffect(() => {
    if (problem?.kind === "session") expire();
  }, [problem]);
  // Among all budgets the expenses are read once somebody opens a band.
  const wanted = !opened && openBand !== null && budget.expenses === null;
  useEffect(() => {
    if (wanted) void store.read();
  }, [store, wanted]);
  const missing = problem ? (
    <div className={styles.none} role="alert">
      <p>{labels.expensesError}</p>
      <button type="button" className={styles.undo} onClick={() => void store.read()}>{labels.retry}</button>
    </div>
  ) : <p className={`${styles.none} ${styles.loading}`} role="status">{labels.expensesLoading}</p>;

  /* ---------- Forms ---------- */

  /** What the focus goes back to, and what stands there if that is gone. */
  const opener = useRef<{ element: HTMLElement; instead: string[] } | null>(null);
  const focusNext = useRef(false);
  /** Every form that is opened gets a number of its own, so that a late answer can tell its form from another trip's. */
  const forms = useRef(0);
  const formNow = useRef<number>(undefined);
  useLayoutEffect(() => {
    formNow.current = form?.key;
  }, [form]);

  const openForm = useCallback((next: NewForm, from: HTMLElement) => {
    if (store.getSnapshot().sending) return;
    store.leaveForm();
    teller.dismiss();
    opener.current = {
      element: from,
      instead: next.kind === "plan" ? ['[data-opens="plan"]'] : next.expense ? [`[data-expense="${next.expense.id}"]`, `[data-category="${next.expense.category}"] [data-part="header"]`] : [],
    };
    setDraftKm(null);
    forms.current += 1;
    setForm({ ...next, key: forms.current });
    if (next.kind === "expense") setOpenBand((open) => (open === next.category ? open : null));
  }, [store, teller]);
  const editExpense = useCallback((expense: Expense, from: HTMLElement) => openForm({ kind: "expense", expense, category: expense.category }, from), [openForm]);

  function closeForm() {
    focusNext.current = true;
    setDraftKm(null);
    setForm(null);
  }

  function leaveForm() {
    if (sending) return;
    store.leaveForm();
    closeForm();
  }

  async function change(work: () => Promise<ChangeResult>): Promise<ChangeProblem | null> {
    const own = form?.key;
    const result = await work();
    const failure: ChangeProblem | null = result === "busy" ? { kind: "unknown" } : result;
    if (failure?.kind === "session") onSessionExpired();
    // Another trip is shown by now, maybe with a form of its own. The message says what became of this one.
    if (formNow.current !== own) return failure;
    if (!failure) closeForm();
    // Nothing was spent, so the water stands as before. The form keeps what is written in it.
    else if (!planning) setDraftKm(null);
    return failure;
  }

  // After the form has gone: its own button, or the band that held the expense if there is no such button any more.
  useEffect(() => {
    if (form || !focusNext.current) return;
    focusNext.current = false;
    const page = scene.current?.closest("main");
    if (!page || !opener.current) return;
    const { element, instead } = opener.current;
    const candidates = [element, ...[...instead, '[data-opens="expense"]'].flatMap((selector) => Array.from(page.querySelectorAll<HTMLElement>(selector)))];
    candidates.find((one) => one.isConnected && !one.closest("[inert]"))?.focus({ preventScroll: true });
  }, [form]);

  // As far as the whole form needs, once its band has opened.
  const formKey = form?.key;
  useEffect(() => {
    if (formKey === undefined) return;
    const timer = window.setTimeout(() => {
      const place = drawing.current?.placeOf(writingIn);
      if (place) window.scrollBy({ top: scrollToShow({ ...place, screen: window.innerHeight, wide }), behavior: still ? "auto" : "smooth" });
    }, still ? 0 : REACH_MS);
    return () => window.clearTimeout(timer);
  }, [formKey, writingIn, wide, still]);

  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    // Escape in the open list of days only closes that list.
    if (event.key !== "Escape" || event.defaultPrevented || event.target instanceof HTMLOptionElement) return;
    // The menu lies over the page, and Escape is for that.
    if (scene.current?.closest("[inert]")) return;
    if (form) leaveForm();
    else if (openBand) setOpenBand(null);
    else if (opened && fromList.current) router.push("/budget", { scroll: false });
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onEscape(event);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  async function undo() {
    const result = await teller.undo();
    if (result !== null && result !== "busy" && result.kind === "session") onSessionExpired();
    // The message has gone, and the button that had the focus with it.
    if (result === null && document.activeElement === document.body) scene.current?.querySelector<HTMLElement>('[data-opens="expense"]')?.focus({ preventScroll: true });
  }

  const actions: BandActions = {
    onToggle(category) {
      if (form?.kind !== "expense") return setOpenBand((open) => (open === category ? null : category));
      if (sending) return;
      if (form.category === category) return leaveForm();
      setOpenBand(null);
      setForm({ ...form, category });
    },
    onAdd(category, from) {
      if (form?.kind !== "expense") return openForm({ kind: "expense", category }, from);
      if (sending) return;
      if (form.category === category) return leaveForm();
      if (form.expense) return openForm({ kind: "expense", category }, from);
      setOpenBand(null);
      setForm({ ...form, category });
    },
    onEdit: editExpense,
  };

  // While something is being written, the mouse does not take the trip away from under it.
  const writing = form !== null;
  const point = useCallback((tripId: string) => {
    if (!writing) onPoint(tripId);
  }, [writing, onPoint]);

  const saveExpense = (request: ExpenseRequest, expense?: Expense) => {
    backToNumber.current = !expense;
    return change(() => store.save(request, expense));
  };

  const said = told.message && (
    <BudgetMessage
      key={`${told.budget.tripId}-${told.message.id}`} message={told.message} of={teller === store ? undefined : told.budget.title} sending={told.sending} language={language}
      onUndo={() => void undo()} onLeave={teller.dismiss}
    />
  );
  const planForm = planning && <PlanForm budget={budget} onDraft={setDraftKm} onCancel={leaveForm} save={(next) => change(() => store.setPlan(next))} />;

  return (
    <main className={styles.page}>
      <BeforeChange of={opened ? "trip" : "all"} tell={leavePage} />
      <div className={styles.wrap}>
        <div ref={scene} className={styles.scene} data-view={opened ? "trip" : "all"} style={{ "--list": `${listHeight(trips.length, wide)}px` } as CSSProperties}>
          {opened ? <TripName trip={budget} failed={failed} language={language} /> : <h1 className={tok.visuallyHidden}>{labels.details.back}</h1>}
          <div className={styles.side} data-part="side">
            {opened && <BackToBudgets language={language} />}
            <BudgetTitle figure={figure} plannedKm={plannedKm} of={opened ? undefined : shown.title} language={language} />
            <BudgetNumber language={language} />
            <UnderNumber ref={under}>
              <div role="status" className={styles.said}>{sayBelow && said}</div>
              {planForm && wide ? <div className={styles.planning}>{planForm}</div> : (
                <div className={styles.words}>
                  {!(said && sayBelow) && <p className={styles.note}>{budgetNote({ budget: { ...shown, plannedKm }, figure, timing, showEur, knowsPlan: opened, language })}</p>}
                  <div className={styles.actions}>
                    <MagneticButton icon={<ItineraryIcon name="plus" />} data-opens="expense" onClick={(event) => openForm({ kind: "expense", category: "food" }, event.currentTarget)}>{labels.details.add}</MagneticButton>
                    <button type="button" className={styles.outlined} data-opens="plan" onClick={(event) => openForm({ kind: "plan" }, event.currentTarget)}>
                      {shown.plannedKm === null ? labels.details.setPlan : labels.details.editPlan}
                    </button>
                    {opened && (
                      <button type="button" className={styles.toggle} aria-pressed={showEur} onClick={() => setShowEur(!showEur)}>
                        <span className={styles.mark} aria-hidden="true" />{labels.details.withEur}
                      </button>
                    )}
                  </div>
                </div>
              )}
              {!opened && wide && <AllTogether trips={trips} language={language} />}
            </UnderNumber>
            <CategoryBands
              byCategory={byCategory} expenses={shown.expenses} missing={missing} startDate={startDate} today={today} open={openBand} form={writingIn && { category: writingIn, host }}
              sending={sending} showEur={showEur} language={language} actions={actions}
            />
          </div>
          <TripRows trips={trips} opened={opened} chosen={id} onPoint={point} language={language} today={now} wide={wide} showEur={showEur} failed={failed} onFail={onFail} />
          {!opened && !wide && <AllTogether trips={trips} language={language} />}
          <BudgetPour />
        </div>
      </div>
      {opened && <ExpenseDays budget={shown} missing={missing} timing={timing} showEur={showEur} language={language} onEdit={editExpense} />}
      <div role="status" className={styles.toast}>{!sayBelow && said}</div>
      <PlanSheet open={planning && !wide} still={still}>{planForm}</PlanSheet>
      {form?.kind === "expense" && createPortal(
        <ExpenseForm
          key={form.key} trip={{ startDate, dayCount: budget.dayCount, today }} expense={form.expense} category={form.category} onDraft={setDraftKm} onCancel={leaveForm}
          save={(request) => saveExpense(request, form.expense)} remove={(expense) => change(() => store.remove(expense))}
        />,
        host,
      )}
    </main>
  );
}
