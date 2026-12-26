// Keeps the plan on screen and on the server together. No runtime imports: node's test runner loads this file as it is.
import type { ItineraryDetails, ItineraryItem, TripDay, TripDetails, TripPlace } from "./api";
import type { Night } from "./trip-nights";
import type { TripProblem } from "./trips";

/** One change to the plan. `position` is the item's place in the day once the change is made; null is the end. */
export type ItineraryChange =
  | { kind: "add"; itemId: string; dayNumber: number; position: number | null; place: TripPlace | null; details: ItineraryDetails }
  | { kind: "update"; itemId: string; details: ItineraryDetails }
  | { kind: "move"; itemId: string; dayNumber: number; position: number }
  | { kind: "remove"; itemId: string }
  | { kind: "order"; dayNumber: number; itemIds: string[] }
  /** Where the nights after these days are spent. The others stay as they are. */
  | { kind: "nights"; nights: readonly Night[] };

type Answer = { ok: true; data: TripDetails } | { ok: false; problem: TripProblem };

export type ItineraryApi = {
  /** Sends one change. Item ids are the server's, except in `add`, where the server gives its own. */
  send(change: ItineraryChange): Promise<Answer>;
  reload(): Promise<Answer>;
};

/**
 * The last change that can be undone. `fromDay` is where the traveller was; `dayNumber` and `position` are where a
 * moved item went.
 */
export type ItineraryUndo =
  | { id: number; kind: "remove" | "move"; item: ItineraryItem; fromDay: number; dayNumber: number; position: number }
  | { id: number; kind: "order"; fromDay: number; dayNumber: number }
  | { id: number; kind: "nights"; fromDay: number; nights: readonly Night[] };

export type ItinerarySnapshot = {
  /** The trip with every change made here, whether or not the server has it yet. */
  trip: TripDetails;
  undo: ItineraryUndo | null;
  problem: TripProblem | null;
  /** Something is typed, waiting or on its way. */
  saving: boolean;
};

type NewItem = { dayNumber: number; position: number | null } & ({ place: TripPlace; title?: undefined } | { place?: undefined; title: string });
type Update = Extract<ItineraryChange, { kind: "update" }>;

/** How long typing has to pause before it is sent. */
export const EDIT_DELAY_MS = 700;

const NO_DETAILS: ItineraryDetails = { title: null, startTime: null, durationMinutes: null, travelMode: null, notes: null };
/** The trip changed somewhere else, so what is on screen can no longer be trusted. */
const STALE_KINDS: readonly TripProblem["kind"][] = ["stale-itinerary", "day-not-found", "item-not-found"];
/** Nothing more can be saved: signed out, or the trip was deleted. */
const FINAL_KINDS: readonly TripProblem["kind"][] = ["session", "not-found"];

/** Everything the API stores about an item. An update replaces all of it, so nothing may be left out. */
export function detailsOf(item: ItineraryItem): ItineraryDetails {
  const { title, startTime, durationMinutes, travelMode, notes } = item;
  return { title, startTime: startTime && startTime.slice(0, 5), durationMinutes, travelMode, notes };
}

function sameDetails(left: ItineraryDetails, right: ItineraryDetails): boolean {
  return left.title === right.title && left.startTime === right.startTime && left.durationMinutes === right.durationMinutes
    && left.travelMode === right.travelMode && left.notes === right.notes;
}

function withItems(day: TripDay, items: readonly ItineraryItem[]): TripDay {
  return { ...day, items: items.map((item, order) => (item.order === order ? item : { ...item, order })) };
}

/** The items in the order of `itemIds`, those it does not name after them. */
function arrange(items: readonly ItineraryItem[], itemIds: readonly string[]): ItineraryItem[] {
  const rank = new Map(itemIds.map((id, index) => [id, index]));
  return [...items].sort((left, right) => (rank.get(left.id) ?? itemIds.length) - (rank.get(right.id) ?? itemIds.length));
}

function findItem(days: readonly TripDay[], itemId: string): { item: ItineraryItem; dayNumber: number; position: number } | null {
  for (const { dayNumber, items } of days) {
    const position = items.findIndex((item) => item.id === itemId);
    if (position >= 0) return { item: items[position], dayNumber, position };
  }
  return null;
}

function insertItem(days: readonly TripDay[], item: ItineraryItem, dayNumber: number, position: number | null): TripDay[] {
  return days.map((day) => (day.dayNumber === dayNumber ? withItems(day, day.items.toSpliced(position ?? day.items.length, 0, item)) : day));
}

function removeItem(days: readonly TripDay[], itemId: string): TripDay[] {
  return days.map((day) => (day.items.some((item) => item.id === itemId) ? withItems(day, day.items.filter((item) => item.id !== itemId)) : day));
}

/** A change to an item or day that is not there leaves the plan as it is. */
function applyChange(days: readonly TripDay[], change: ItineraryChange): readonly TripDay[] {
  if (change.kind === "add") {
    return insertItem(days, { ...change.details, id: change.itemId, order: -1, place: change.place }, change.dayNumber, change.position);
  }
  if (change.kind === "order") {
    return days.map((day) => (day.dayNumber === change.dayNumber ? withItems(day, arrange(day.items, change.itemIds)) : day));
  }
  if (change.kind === "nights") {
    const chosen = new Map(change.nights.map(({ dayNumber, accommodation }) => [dayNumber, accommodation]));
    return days.map((day) => (chosen.has(day.dayNumber) ? { ...day, accommodation: chosen.get(day.dayNumber) ?? null } : day));
  }
  const found = findItem(days, change.itemId);
  if (!found) return days;
  if (change.kind === "remove") return removeItem(days, change.itemId);
  if (change.kind === "update") {
    return days.map((day) => (day.dayNumber !== found.dayNumber ? day
      : { ...day, items: day.items.map((item) => (item === found.item ? { ...item, ...change.details } : item)) }));
  }
  if (!days.some((day) => day.dayNumber === change.dayNumber)) return days;
  return insertItem(removeItem(days, change.itemId), found.item, change.dayNumber, change.position);
}

/** The API request behind a change; `path` follows `/api/trips/{id}`. */
export function itineraryRequest(change: ItineraryChange): { method: "POST" | "PUT" | "DELETE"; path: string; body?: object } {
  if (change.kind === "add") {
    const { dayNumber, position, place, details } = change;
    return { method: "POST", path: `/days/${dayNumber}/items`, body: { ...details, placeId: place?.id ?? null, position } };
  }
  if (change.kind === "order") return { method: "PUT", path: `/days/${change.dayNumber}/order`, body: { itemIds: change.itemIds } };
  if (change.kind === "nights") {
    return { method: "PUT", path: "/nights", body: { nights: change.nights.map(({ dayNumber, accommodation }) => ({ dayNumber, accommodationId: accommodation?.id ?? null })) } };
  }
  const path = `/items/${encodeURIComponent(change.itemId)}`;
  if (change.kind === "update") return { method: "PUT", path, body: change.details };
  if (change.kind === "move") return { method: "POST", path: `${path}/move`, body: { dayNumber: change.dayNumber, position: change.position } };
  return { method: "DELETE", path };
}

export type ItinerarySync = ReturnType<typeof createItinerarySync>;

/**
 * Every change to the plan goes through here. It shows at once and waits its turn: the server gets one change at
 * a time, and the screen shows the server's last answer with the waiting changes on top. A change that fails
 * therefore takes itself back.
 */
export function createItinerarySync(initial: TripDetails, api: ItineraryApi) {
  let server = initial;
  let queue: ItineraryChange[] = [];
  /** The edit still being typed. It is on screen, but not in the queue yet. */
  let typed: { change: Update; timer: ReturnType<typeof setTimeout> } | null = null;
  let undo: (ItineraryUndo & { change: ItineraryChange }) | null = null;
  let problem: TripProblem | null = null;
  let running = false;
  let counter = 0;
  let waiting: (() => void)[] = [];
  const listeners = new Set<() => void>();
  // An item keeps the id it has on screen when the server gives it another one: once it is added, or put back
  // after a removal. The screen would otherwise lose its focus and its open editor.
  const serverIds = new Map<string, string>();
  const screenIds = new Map<string, string>();
  let snapshot = buildSnapshot();

  function screenDays(): readonly TripDay[] {
    return server.days.map((day) => withItems(day, [...day.items]
      .sort((left, right) => left.order - right.order)
      .map((item) => ({ ...item, id: screenIds.get(item.id) ?? item.id }))));
  }

  function buildSnapshot(): ItinerarySnapshot {
    const changes = typed ? [...queue, typed.change] : queue;
    return { trip: { ...server, days: [...changes.reduce(applyChange, screenDays())] }, undo, problem, saving: changes.length > 0 };
  }

  function emit() {
    snapshot = buildSnapshot();
    for (const listener of [...listeners]) listener();
  }

  /** The change as the server knows it, or null when its item is not there (it was never added, or is already gone). */
  function requestFor(change: ItineraryChange): ItineraryChange | null {
    if (change.kind === "nights") return change;
    if (change.kind === "order") {
      const itemIds = change.itemIds.map((id) => serverIds.get(id) ?? id);
      const day = server.days.find(({ dayNumber }) => dayNumber === change.dayNumber);
      // The API wants every item of the day: without one that was never added, with one whose removal failed.
      return { ...change, itemIds: day ? arrange(day.items, itemIds).map((item) => item.id) : itemIds };
    }
    const itemId = change.kind === "add" ? change.itemId : serverIds.get(change.itemId) ?? change.itemId;
    if (change.kind !== "add" && !findItem(server.days, itemId)) return null;
    if (change.kind === "remove" || change.kind === "update" || change.position === null) return { ...change, itemId };
    // The day may have become shorter in another tab.
    const others = server.days.find((day) => day.dayNumber === change.dayNumber)?.items.filter((item) => item.id !== itemId);
    return { ...change, itemId, position: others ? Math.min(change.position, others.length) : change.position };
  }

  /** The answer does not say which item is the new one: it is the one that was not there before. */
  function adoptNewItem(change: Extract<ItineraryChange, { kind: "add" }>, answer: TripDetails) {
    const known = new Set(server.days.flatMap((day) => day.items).map((item) => item.id));
    const added = answer.days.find((day) => day.dayNumber === change.dayNumber)?.items
      .findLast((item) => !known.has(item.id) && item.place?.id === change.place?.id && item.title === change.details.title);
    if (!added) return;
    serverIds.set(change.itemId, added.id);
    screenIds.set(added.id, change.itemId);
  }

  async function handleFailure(change: ItineraryChange, failure: TripProblem) {
    if (STALE_KINDS.includes(failure.kind)) {
      const answer = await api.reload();
      queue = [];
      if (answer.ok) server = answer.data;
      // An item that is already gone is as removed as the traveller wanted it.
      const wanted = change.kind === "remove" && failure.kind === "item-not-found";
      problem = !answer.ok ? answer.problem : wanted ? null : { kind: "stale-itinerary" };
    } else {
      queue = FINAL_KINDS.includes(failure.kind) ? [] : queue.slice(1);
      problem = failure;
    }
    undo = null;
    if (problem && FINAL_KINDS.includes(problem.kind) && typed) {
      clearTimeout(typed.timer);
      typed = null;
    }
  }

  async function run() {
    if (running) return;
    running = true;
    while (queue.length > 0) {
      const change = queue[0];
      const request = requestFor(change);
      if (!request) {
        queue = queue.slice(1);
      } else {
        const answer = await api.send(request);
        if (answer.ok) {
          if (change.kind === "add") adoptNewItem(change, answer.data);
          server = answer.data;
          queue = queue.slice(1);
        } else await handleFailure(change, answer.problem);
      }
      emit();
    }
    running = false;
    const done = waiting;
    waiting = [];
    for (const resolve of done) resolve();
  }

  function enqueue(change: ItineraryChange, nextUndo: typeof undo) {
    release();
    queue = [...queue, change];
    undo = nextUndo;
    problem = null;
    emit();
    void run();
  }

  /** Sends what was typed without waiting for a pause. */
  function release() {
    if (!typed) return;
    const { change, timer } = typed;
    clearTimeout(timer);
    typed = null;
    const found = findItem(queue.reduce(applyChange, screenDays()), change.itemId);
    if (found && !sameDetails(detailsOf(found.item), change.details)) {
      queue = [...queue, change];
      emit();
      void run();
    } else emit();
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,

    /** Adds a place or a free item and returns the id it has on screen. */
    add({ dayNumber, position, place, title }: NewItem): string {
      // Not crypto.randomUUID: it does not exist on a page opened over plain http, like a phone on the local network.
      const itemId = `new-${counter += 1}`;
      enqueue({ kind: "add", itemId, dayNumber, position, place: place ?? null, details: { ...NO_DETAILS, title: title ?? null } }, null);
      return itemId;
    },

    move(itemId: string, dayNumber: number, position: number) {
      const found = findItem(snapshot.trip.days, itemId);
      if (!found || (found.dayNumber === dayNumber && found.position === position)) return;
      const back: ItineraryChange = { kind: "move", itemId, dayNumber: found.dayNumber, position: found.position };
      enqueue({ kind: "move", itemId, dayNumber, position },
        { id: counter += 1, kind: "move", item: found.item, fromDay: found.dayNumber, dayNumber, position, change: back });
    },

    remove(itemId: string) {
      const found = findItem(snapshot.trip.days, itemId);
      if (!found) return;
      const { item, dayNumber, position } = found;
      const back: ItineraryChange = { kind: "add", itemId, dayNumber, position, place: item.place, details: detailsOf(item) };
      enqueue({ kind: "remove", itemId }, { id: counter += 1, kind: "remove", item, fromDay: dayNumber, dayNumber, position, change: back });
    },

    /** Gives a day a new order. */
    reorder(dayNumber: number, itemIds: readonly string[]) {
      const now = snapshot.trip.days.find((day) => day.dayNumber === dayNumber)?.items.map((item) => item.id);
      if (!now || now.join() === itemIds.join()) return;
      enqueue({ kind: "order", dayNumber, itemIds: [...itemIds] },
        { id: counter += 1, kind: "order", fromDay: dayNumber, dayNumber, change: { kind: "order", dayNumber, itemIds: now } });
    },

    /** Says where nights are spent. */
    setNights(nights: readonly Night[]) {
      const now = new Map(snapshot.trip.days.map((day) => [day.dayNumber, day.accommodation]));
      const before = nights.map(({ dayNumber }): Night => ({ dayNumber, accommodation: now.get(dayNumber) ?? null }));
      if (before.every(({ accommodation }, index) => accommodation?.id === nights[index].accommodation?.id)) return;
      enqueue({ kind: "nights", nights }, { id: counter += 1, kind: "nights", fromDay: nights[0].dayNumber, nights, change: { kind: "nights", nights: before } });
    },

    /** Removes an item that was only just added. That already is the undo, so it offers no other. */
    takeBack(itemId: string) {
      if (findItem(snapshot.trip.days, itemId)) enqueue({ kind: "remove", itemId }, null);
    },

    /** Shows new details at once and sends them once typing pauses. */
    edit(itemId: string, details: ItineraryDetails) {
      if (typed && typed.change.itemId !== itemId) release();
      if (typed) clearTimeout(typed.timer);
      typed = { change: { kind: "update", itemId, details }, timer: setTimeout(release, EDIT_DELAY_MS) };
      undo = null;
      problem = null;
      emit();
    },
    release,

    /** Undoes the change behind the message with this id; a message that is on its way out no longer counts. */
    undo(id: number): ItineraryUndo | null {
      const undone = undo;
      if (undone?.id !== id) return null;
      enqueue(undone.change, null);
      return undone;
    },
    dismissUndo() {
      undo = null;
      emit();
    },
    dismissProblem() {
      problem = null;
      emit();
    },

    /** Resolves once the server has answered every change. */
    settled(): Promise<void> {
      release();
      return running ? new Promise((resolve) => { waiting.push(resolve); }) : Promise.resolve();
    },
    /** The trip was saved in another way, such as its form. */
    replace(trip: TripDetails) {
      server = trip;
      undo = null;
      problem = null;
      emit();
    },
  };
}
