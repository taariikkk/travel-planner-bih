// What the overview shows: the answer of the server, the trip that is open and the chosen day. It refreshes silently,
// opens another trip, and drops every answer that came too late. No runtime imports: node's test runner loads this file.
import type { Dashboard, SavedPlace, TripBudget, TripDetails } from "./api";
import type { TripProblem } from "./trips";

type Result<T> = { ok: true; data: T } | { ok: false; problem: TripProblem };

export type OverviewApi = {
  load(signal: AbortSignal): Promise<Result<Dashboard>>;
  loadTrip(id: string, signal: AbortSignal): Promise<Result<TripDetails>>;
};

/** `gone-next`: the open trip was deleted elsewhere and another one took its place. `gone`: it only went away. */
export type OverviewEvent = { id: number; kind: "gone" | "gone-next" | "trip-error" };

export type OverviewSnapshot = {
  status: "loading" | "error" | "ready";
  /** It is being tried again after an error. */
  retrying: boolean;
  dashboard: Dashboard | null;
  /** Null while there is none ahead. */
  trip: TripDetails | null;
  dayNumber: number;
  /** The trip that was asked for and is on its way. */
  opening: string | null;
  event: OverviewEvent | null;
  /** The session is over: the page has to send the traveller to the login. */
  expired: boolean;
};

/** What a fresh answer does with the trip that is open. A trip that is over makes room for the next one without a word. */
export function tripAfter(openId: string | null, { trip, trips, today }: Pick<Dashboard, "trip" | "trips" | "today">): { id: string | null; gone: boolean } {
  const open = openId === null ? null : trips.find(({ tripId }) => tripId === openId);
  if (open && (open.endDate === null || open.endDate >= today)) return { id: open.tripId, gone: false };
  return { id: trip?.id ?? null, gone: openId !== null && !open };
}

/** Today while the trip is under way, else its first day. */
const firstDay = (trip: TripDetails | null, today: string) => trip?.days.find(({ date }) => date === today)?.dayNumber ?? 1;

export function createOverview(api: OverviewApi) {
  let snapshot: OverviewSnapshot = {
    status: "loading", retrying: false, dashboard: null, trip: null, dayNumber: 1, opening: null, event: null, expired: false,
  };
  const listeners = new Set<() => void>();
  let job: { kind: "refresh" | "trip"; controller: AbortController } | null = null;
  /** The overview is older than something that happened, so it has to be read once more. */
  let due = false;
  let events = 0;

  function set(change: Partial<OverviewSnapshot>) {
    snapshot = { ...snapshot, ...change };
    for (const listener of [...listeners]) listener();
  }

  const event = (kind: OverviewEvent["kind"]): OverviewEvent => ({ id: ++events, kind });

  /** Runs one piece of work at a time. A newer one aborts the one before it, whose answer is never seen again. */
  function run(kind: "refresh" | "trip", work: (signal: AbortSignal) => Promise<void>) {
    job?.controller.abort();
    const controller = new AbortController();
    const mine = { kind, controller };
    job = mine;
    work(controller.signal)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) throw error;
      })
      .finally(() => {
        if (job !== mine) return;
        job = null;
        if (due && kind === "trip") refresh();
      });
  }

  async function readOverview(signal: AbortSignal) {
    const wanted = snapshot.opening ?? snapshot.trip?.id ?? null;
    const answer = await api.load(signal);
    if (signal.aborted) return;
    if (!answer.ok) {
      due = false;
      if (answer.problem.kind === "session") return set({ expired: true, retrying: false });
      // What is on the screen is still true enough; it is read again the next time the traveller comes back.
      const error = snapshot.dashboard ? null : { status: "error" as const, retrying: false };
      if (error || snapshot.opening) set({ opening: null, ...error });
      return;
    }
    const dashboard = answer.data;
    const next = tripAfter(wanted, dashboard);
    let trip = dashboard.trip;
    if (next.id !== null && next.id !== dashboard.trip?.id) {
      const read = await api.loadTrip(next.id, signal);
      if (signal.aborted) return;
      if (read.ok) trip = read.data;
      else if (read.problem.kind === "session") return set({ expired: true });
      else if (read.problem.kind === "not-found") next.gone = true;
      else if (snapshot.trip?.id === next.id) trip = snapshot.trip;
    }
    due = false;
    const same = trip !== null && trip.id === snapshot.trip?.id && trip.days.some(({ dayNumber }) => dayNumber === snapshot.dayNumber);
    set({
      status: "ready", retrying: false, dashboard, trip, opening: null,
      dayNumber: same ? snapshot.dayNumber : firstDay(trip, dashboard.today),
      ...(next.gone && { event: event(trip ? "gone-next" : "gone") }),
    });
  }

  /** Reads everything again. With something on the screen it does so silently. */
  function refresh() {
    due = true;
    if (job?.kind === "trip") return;
    if (snapshot.status === "error") set({ retrying: true });
    run("refresh", readOverview);
  }

  function open(id: string) {
    if (id === (snapshot.opening ?? snapshot.trip?.id)) return;
    if (id === snapshot.trip?.id) {
      job?.controller.abort();
      job = null;
      set({ opening: null });
      if (due) refresh();
      return;
    }
    set({ opening: id, event: null });
    run("trip", async (signal) => {
      const answer = await api.loadTrip(id, signal);
      if (signal.aborted) return;
      if (answer.ok) return set({ trip: answer.data, opening: null, dayNumber: firstDay(answer.data, snapshot.dashboard?.today ?? "") });
      if (answer.problem.kind === "session") return set({ opening: null, expired: true });
      const gone = answer.problem.kind === "not-found";
      set({ opening: null, event: event(gone ? "gone" : "trip-error") });
      if (gone) due = true;
    });
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    refresh,
    open,
    chooseDay(dayNumber: number) {
      if (dayNumber !== snapshot.dayNumber) set({ dayNumber });
    },
    /** The answer to a change of the trip. The overview is read again, because its other parts may have changed as well. */
    apply(trip: TripDetails) {
      if (trip.id === snapshot.trip?.id) {
        const kept = trip.days.some(({ dayNumber }) => dayNumber === snapshot.dayNumber);
        set({ trip, ...(!kept && { dayNumber: firstDay(trip, snapshot.dashboard?.today ?? "") }) });
      }
      refresh();
    },
    applyBudget({ tripId, plannedKm, totalKm }: Pick<TripBudget, "tripId" | "plannedKm" | "totalKm">) {
      const { dashboard } = snapshot;
      if (dashboard) set({ dashboard: { ...dashboard, trips: dashboard.trips.map((trip) => (trip.tripId === tripId ? { ...trip, plannedKm, totalKm } : trip)) } });
      refresh();
    },
    /** Read again as well: an overview that was already on its way does not know about the change. */
    applySaved(change: (saved: SavedPlace[]) => SavedPlace[]) {
      const { dashboard } = snapshot;
      if (dashboard) set({ dashboard: { ...dashboard, saved: change(dashboard.saved) } });
      refresh();
    },
    dismiss() {
      if (snapshot.event) set({ event: null });
    },
    /** The page is being left. Whatever it still asked for is asked again when it comes back. */
    stop() {
      job?.controller.abort();
      job = null;
    },
  };
}

export type Overview = ReturnType<typeof createOverview>;
