"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useEffectEvent, useId, useMemo, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useAuth } from "../components/auth-provider";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN, springSnappy } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { useCuratedDestinations } from "../components/trips/use-destination-search";
import type { Dashboard as Answer, TripBudgetSummary, TripDetails } from "../lib/api";
import { addAgain } from "../lib/budget-store";
import { busyDates } from "../lib/calendar";
import { firstName, greetingAt, tripTiming } from "../lib/dashboard";
import { formatKm, text } from "../lib/i18n";
import { createOverview } from "../lib/overview-store";
import { draftFromSearch, type TripFormState, tripsAhead } from "../lib/trips";
import { useSarajevoToday } from "../trips/[id]/use-sarajevo-now";
import { changeItinerary, getDashboard, getTrip, useSessionExpiry } from "../trips/trip-api";
import { DashboardNotices, type Said, type Trouble, type Undo } from "./dashboard-notices";
import styles from "./dashboard.module.css";
import { FirstTrip } from "./first-trip";
import { NewTrip } from "./new-trip";
import { OpenTrip } from "./open-trip";
import { type SavedAction, SavedDialogs } from "./saved-dialogs";
import { SavedSection } from "./saved-section";
import { type TripAction, TripDialogs } from "./trip-dialogs";
import { TripSearch } from "./trip-search";
import { savedName, useSavedChanges } from "./use-saved-changes";
import { useTripSearch } from "./use-trip-search";

const NO_SAVED: Answer["saved"] = [];
const NO_TRIPS: Answer["trips"] = [];
const NO_MONEY = { plannedKm: null, totalKm: 0 };

/** The page a traveller comes back to: the trip that is closest, what it still misses, and where to go next. */
export function DashboardView() {
  const { token, user } = useAuth();
  return token ? <Dashboard key={token} token={token} name={firstName(user?.displayName)} /> : null;
}

function Dashboard({ token, name }: { token: string; name: string | null }) {
  const labels = text[useLanguage()].dashboard;
  const router = useRouter();
  const expireSession = useSessionExpiry("/dashboard");
  const today = useSarajevoToday();
  const [store] = useState(() => createOverview({ load: (signal) => getDashboard(token, signal), loadTrip: (id, signal) => getTrip(token, id, signal) }));
  const { status, retrying, dashboard, trip, dayNumber, opening, event, expired } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [action, setAction] = useState<TripAction | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const search = useTripSearch();
  const [newTrip, setNewTrip] = useState<TripFormState | null>(null);
  const [savedAction, setSavedAction] = useState<SavedAction | null>(null);
  const clear = () => { setSaid(null); setTrouble(null); };
  const list = useSavedChanges(token, store, { clear, say: setSaid, fail: setTrouble, expire: expireSession });

  // Again when the date changes in Sarajevo, and when the traveller comes back to the tab: something may have changed elsewhere.
  useEffect(() => {
    store.refresh();
    return store.stop;
  }, [store, today]);
  useEffect(() => {
    const comeBack = () => { if (document.visibilityState === "visible") store.refresh(); };
    document.addEventListener("visibilitychange", comeBack);
    return () => document.removeEventListener("visibilitychange", comeBack);
  }, [store]);

  const expire = useEffectEvent(expireSession);
  useEffect(() => {
    if (expired) expire();
  }, [expired]);

  function act(next: TripAction) {
    clear();
    setAction(next);
  }

  function actOnSaved(next: SavedAction) {
    clear();
    setSavedAction(next);
  }

  function showTrip(next: TripDetails, outcome: Said | null) {
    store.apply(next);
    setAction(null);
    setTrouble(null);
    setSaid(outcome);
  }

  async function takeBack(undo: Undo) {
    const before = said;
    clear();
    if (undo.kind === "saved") {
      if (!(await list.restore(undo.saved))) setSaid(before);
      return;
    }
    if (undo.kind === "expense") {
      const added = await addAgain(undo.add, undo.expense);
      if (added.ok) return store.applyBudget(added.data);
      if (added.problem.kind === "session") return expireSession();
      setSaid(before);
      return setTrouble("change");
    }
    const result = await changeItinerary(token, undo.tripId, undo.kind === "nights" ? { kind: "nights", nights: undo.nights } : { kind: "remove", itemId: undo.itemId });
    if (result.ok) return showTrip(result.data, undo.kind === "item" ? { text: (words) => words.said.placeTakenBack(undo.name) } : null);
    if (result.problem.kind === "session") return expireSession();
    const unknown = result.problem.kind === "unknown";
    // The way back stays, so it can be tried again.
    if (unknown) setSaid(before);
    setTrouble(unknown ? "change" : "stale");
    store.refresh();
  }

  const now = dashboard?.today ?? today;
  const money = trip && (dashboard?.trips.find(({ tripId }) => tripId === trip.id) ?? NO_MONEY);
  const { trips, saved } = dashboard ?? { trips: NO_TRIPS, saved: NO_SAVED };
  const nothingAhead = dashboard !== null && trip === null;
  const curated = useCuratedDestinations(nothingAhead || search.panel === "list");
  const busy = useMemo(() => busyDates(trips), [trips]);
  /** On the way the plan of the day comes first. The field never moves from under somebody who is using it. */
  const onTheWay = trips.some((one) => tripTiming(one, now).kind === "current");
  const [searchBelow, setSearchBelow] = useState(false);
  if (searchBelow !== onTheWay && !search.used) setSearchBelow(onTheWay);

  const field = (
    <TripSearch
      search={search} saved={saved} curated={curated} busy={busy} today={now}
      onStart={(where, when) => { setSaid(null); setNewTrip(draftFromSearch(where, when)); }}
    />
  );

  return (
    <main className={styles.page}>
      <Hello name={name} dashboard={dashboard} />
      {!nothingAhead && !searchBelow && <div className={styles.search}>{field}</div>}

      {status === "loading" && <p role="status" className={styles.waiting}>{labels.loading}</p>}
      {status === "error" && (
        <section className={styles.failure} role="alert">
          <h2>{labels.errorTitle}</h2>
          <p>{labels.errorText}</p>
          <MagneticButton variant="ghost" pending={retrying} onClick={store.refresh}>{labels.retry}</MagneticButton>
        </section>
      )}

      {dashboard && trip && money && (
        <>
          <TripTabs trips={tripsAhead(trips, now)} today={now} openId={opening ?? trip.id} opening={opening !== null} onOpen={store.open} />
          <OpenTrip
            open={{ trip, dayNumber, money }} opening={opening !== null} today={now} saved={saved} adding={list.adding}
            onChooseDay={store.chooseDay} onAct={act} onAdd={(suggestion, from) => void list.addIdea(suggestion, from)}
          />
          {searchBelow && (
            <section className={styles.nextTrip} aria-labelledby="next-trip">
              <h2 id="next-trip">{labels.nextTrip}</h2>
              {field}
            </section>
          )}
        </>
      )}
      {nothingAhead && <FirstTrip search={search} curated={curated} again={trips.length > 0}>{field}</FirstTrip>}
      {/* Somebody who has neither trips nor saved places is asked only where to go. */}
      {dashboard && (trip || saved.length > 0) && (
        <SavedSection
          saved={saved} trip={trip} leaving={list.leaving} onPlan={(town) => actOnSaved({ kind: "plan", town })} onAddToDay={(spot) => actOnSaved({ kind: "day", spot })}
          onRemove={(one) => void list.remove(one)}
        />
      )}

      {action && (
        <TripDialogs
          action={action.trip.id === trip?.id ? { ...action, trip } : action} token={token} onClose={() => setAction(null)}
          today={now} money={trips.find(({ tripId }) => tripId === action.trip.id) ?? NO_MONEY}
          onBudget={(budget, outcome) => {
            store.applyBudget(budget);
            if (!outcome) return;
            setAction(null);
            setSaid(outcome);
          }}
          onTrip={showTrip} onStale={store.refresh} onSessionExpired={expireSession}
        />
      )}
      {savedAction && (
        <SavedDialogs
          action={savedAction} when={search.when} open={trip} onClose={() => setSavedAction(null)}
          onPlaced={(changed, day, itemId, place) => {
            // First the dialog has to go: while it is there, the page cannot be scrolled to the bridge.
            flushSync(() => setSavedAction(null));
            void list.placed(changed, day, itemId, place);
          }}
          onPlanned={(town, changed) => {
            // A new trip opens on its own page, as it does from the search.
            if (!trips.some(({ tripId }) => tripId === changed.id)) return router.push(`/trips/${changed.id}`);
            setSavedAction(null);
            showTrip(changed, { text: (words) => words.said.townAdded(savedName(town), changed.title) });
          }}
        />
      )}
      {newTrip && <NewTrip token={token} initial={newTrip} onClose={() => setNewTrip(null)} onSessionExpired={expireSession} />}
      <DashboardNotices
        said={said} trouble={trouble} event={event} onUndo={(undo) => void takeBack(undo)} onDismissSaid={() => setSaid(null)}
        onDismissTrouble={() => { setTrouble(null); store.dismiss(); }}
      />
    </main>
  );
}

function Hello({ name, dashboard }: { name: string | null; dashboard: Answer | null }) {
  const language = useLanguage();
  const labels = text[language].dashboard;
  const reduce = useReducedMotion();
  const [greeting] = useState(() => greetingAt(new Date().getHours()));
  const total = (href: string, figure: ReactNode, words: string) => <li><Link href={href}><b>{figure}</b> {words}</Link></li>;

  return (
    <header className={styles.hello}>
      <h1>
        <span className={tok.lineMask}>
          <motion.span className={tok.line} initial={reduce ? false : { y: LINE_HIDDEN }} animate={{ y: "0%" }} transition={{ duration: 1, ease: easeOutExpo }}>
            {labels.hello(labels.greeting[greeting], name)}
          </motion.span>
        </span>
      </h1>
      {dashboard && dashboard.trips.length > 0 && (
        <ul className={styles.totals}>
          {total("/trips", dashboard.trips.length, labels.totals.trips(dashboard.trips.length))}
          {total("#saved", dashboard.saved.length, labels.totals.saved(dashboard.saved.length))}
          {total("/budget", formatKm(dashboard.totals.spentKm, language), labels.totals.spent)}
        </ul>
      )}
    </header>
  );
}

type TabsProps = { trips: readonly TripBudgetSummary[]; today: string; openId: string; opening: boolean; onOpen(id: string): void };

/** The trips ahead, when there is more than one to choose from. */
function TripTabs({ trips, today, openId, opening, onOpen }: TabsProps) {
  const labels = text[useLanguage()].dashboard;
  const reduce = useReducedMotion();
  const id = useId();
  if (trips.length < 2) return null;
  return (
    <nav className={styles.trips} aria-label={labels.tabs}>
      <motion.ul layoutScroll className={styles.tripsRow}>
        {trips.map((trip) => {
          const open = trip.tripId === openId;
          return (
            <li key={trip.tripId}>
              <button
                type="button" aria-pressed={open} aria-busy={(open && opening) || undefined}
                onClick={(event) => {
                  onOpen(trip.tripId);
                  event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
                }}
              >
                <b>{trip.title}</b>
                <small>{labels.soon(tripTiming(trip, today))}</small>
              </button>
              {open && <motion.span layoutId={`${id}-mark`} className={styles.mark} transition={reduce ? { duration: 0 } : springSnappy} aria-hidden="true" />}
            </li>
          );
        })}
      </motion.ul>
      <Link href="/trips" className={styles.link}>{labels.allTrips}</Link>
    </nav>
  );
}
