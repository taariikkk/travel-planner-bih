// The budgets while they are being changed. `createBudgetStore` is that of one trip: one change at a time, what it did, and
// the way back. `createBudgetBook` holds those of all trips, with the list they are chosen from. Money is shown only when
// the server has it. No runtime imports: node's test runner loads this file.
import type { Expense, ExpenseCategory, ExpenseRequest, TripBudget, TripBudgetSummary } from "./api";
import type { AddAnswer, ChangeProblem } from "./budget";
import type { TripProblem } from "./trips";

type Answer<T> = { ok: true; data: T } | { ok: false; problem: TripProblem };
type BudgetAnswer = Answer<TripBudget>;
export type Adder = (request: ExpenseRequest, before?: readonly Expense[]) => Promise<AddAnswer>;

export type BudgetApi = {
  read(): Promise<BudgetAnswer>;
  /** A new one for every form and every undo: it remembers what was sent but never answered (`createExpenseAdder`). */
  adder(): Adder;
  update(expenseId: string, request: ExpenseRequest): Promise<BudgetAnswer>;
  remove(expenseId: string): Promise<BudgetAnswer>;
  setPlan(plannedKm: number | null): Promise<BudgetAnswer>;
};

/**
 * What the last change did. `expense-gone`: it was deleted elsewhere. `not-undone`: the undo failed and can be tried again.
 * `not-saved`: it failed after its form was left, so nothing else says so. `expense` is then the one that was to be added.
 */
export type BudgetMessage = {
  id: number;
  kind: "added" | "changed" | "removed" | "plan" | "expense-gone" | "not-undone" | "not-saved";
  expense?: Expense;
  plannedKm?: number | null;
  canUndo: boolean;
};

/** Money that went from what is left into a category (`in`), or came back. */
export type Movement = { id: number; direction: "in" | "back"; category: ExpenseCategory; amountKm: number };

/** The list of all budgets knows the sums of a trip, but not its expenses: they are null until they have been read. */
export type KnownBudget = Omit<TripBudget, "expenses"> & { expenses: Expense[] | null };

export type BudgetSnapshot = {
  budget: KnownBudget;
  /** A change is on its way, and no other one may start. */
  sending: boolean;
  message: BudgetMessage | null;
  /** Money on its way between the number and a band, until it is there. */
  movement: Movement | null;
  /** Why the expenses could not be read, or that the trip or the session is gone. */
  problem: TripProblem | null;
};

/** `null` when it is done, `busy` when another change is still on its way. */
export type ChangeResult = ChangeProblem | "busy" | null;

type Outcome = { problem: ChangeProblem | null; change?: Partial<BudgetSnapshot> };
type Undo = () => Promise<Outcome>;

const requestFrom = ({ category, amountKm, description, dayNumber }: Expense): ExpenseRequest => ({ category, amountKm, description, dayNumber });

/** The trip may have got shorter since: then the money stays, without its day. */
async function onAnyDay<T extends AddAnswer>(send: (request: ExpenseRequest) => Promise<T>, request: ExpenseRequest): Promise<T> {
  const answer = await send(request);
  return !answer.ok && answer.problem.kind === "day-not-found" ? send({ ...request, dayNumber: null }) : answer;
}

/** Takes a deletion back. Every try for the same expense uses the same `add`, so it is never there twice. */
export const addAgain = (add: Adder, expense: Expense, before?: readonly Expense[]): Promise<AddAnswer> => (
  onAnyDay((request) => add(request, before), requestFrom(expense))
);

export function createBudgetStore(budget: KnownBudget, api: BudgetApi) {
  let snapshot: BudgetSnapshot = { budget, sending: false, message: null, movement: null, problem: null };
  const listeners = new Set<() => void>();
  let ids = 0;
  let undoLast: Undo | null = null;
  /** Serves one form, from its opening until it is saved or left. */
  let adder: Adder | null = null;
  /** The last form ended without an answer, so the server may have more than the screen shows. */
  let inDoubt = false;
  /** An expense whose deletion was sent but never answered. */
  let removing: string | null = null;
  /** Counts the changes, so that a budget read before one of them is never shown after it. */
  let changes = 0;
  /** Counts those that brought a budget with them. */
  let brought = 0;
  /** A budget was read while a change was on its way, and had to be dropped. */
  let missed = false;
  /** Another trip is on the screen. */
  let away = false;
  /** The form whose change is on its way was left, so it cannot say what became of it. */
  let formLeft = false;

  function set(change: Partial<BudgetSnapshot>) {
    snapshot = { ...snapshot, ...change };
    for (const listener of [...listeners]) listener();
  }

  const message = (said: Omit<BudgetMessage, "id">): BudgetMessage => ({ id: ++ids, ...said });
  const movement = (direction: Movement["direction"], { category, amountKm }: ExpenseRequest): Movement => ({ id: ++ids, direction, category, amountKm });

  async function run(work: () => Promise<Outcome>): Promise<ChangeResult> {
    if (snapshot.sending) return "busy";
    changes += 1;
    set({ sending: true });
    let outcome: Outcome = { problem: null };
    try {
      outcome = await work();
      return outcome.problem;
    } finally {
      const { change } = outcome;
      if (change?.budget) brought += 1;
      set({ sending: false, ...change, ...(away && { movement: null }) });
      if (missed && !change?.budget) void read();
      missed = false;
    }
  }

  /** What a form sends. Its failure leaves everything as it was, except for a budget that has changed elsewhere. */
  async function fromForm(work: () => Promise<Outcome>, added?: ExpenseRequest): Promise<ChangeResult> {
    const result = await run(async () => {
      formLeft = false;
      const outcome = await work();
      const { problem, change } = outcome;
      inDoubt = problem?.kind === "unknown" || problem?.kind === "unsure";
      if (!problem || !formLeft) return outcome;
      const expense = added && { id: "", createdAt: "", ...added };
      return { problem, change: { ...change, message: message({ kind: "not-saved", expense, canUndo: false }) } };
    });
    if (formLeft && result !== "busy") leaveForm();
    return result;
  }

  /** The form is closed without saving. If an answer was lost, the page now shows what the server really has. */
  function leaveForm() {
    if (snapshot.sending) return;
    formLeft = false;
    adder = null;
    removing = null;
    if (!inDoubt) return;
    inDoubt = false;
    void read();
  }

  /** The money is there. An earlier one that comes late does not stop the one that is on its way now. */
  function land(id: number) {
    if (snapshot.movement?.id === id) set({ movement: null });
  }

  /** Reads the budget again. A change that starts in the meantime brings a newer one with its answer, unless it is refused. */
  async function read(): Promise<void> {
    const [seen, had] = [changes, brought];
    const answer = await api.read();
    if (answer.ok) {
      if (brought !== had) return;
      if (snapshot.sending) missed = true;
      else if (changes !== seen) return read();
      else set({ budget: answer.data, problem: null });
    } else if (snapshot.budget.expenses === null || answer.problem.kind !== "unknown") set({ problem: answer.problem });
  }

  async function failed(problem: ChangeProblem): Promise<Outcome> {
    if (problem.kind !== "expense-not-found" && problem.kind !== "day-not-found") return { problem };
    const current = await api.read();
    if (problem.kind === "day-not-found") return { problem, change: current.ok ? { budget: current.data } : undefined };
    if (!current.ok) return { problem: current.problem };
    undoLast = null;
    return { problem: null, change: { budget: current.data, message: message({ kind: "expense-gone", canUndo: false }), movement: null } };
  }

  const undone = (next: TripBudget, poured: Movement | null = null): Outcome => ({ problem: null, change: { budget: next, message: null, movement: poured } });

  const undoAdded = (expense: Expense): Undo => async () => {
    let answer = await api.remove(expense.id);
    // It is gone already, by an earlier try whose answer was lost or by another tab. That is what was asked for.
    if (!answer.ok && answer.problem.kind === "expense-not-found") answer = await api.read();
    return answer.ok ? undone(answer.data, movement("back", expense)) : { problem: answer.problem };
  };

  const undoChanged = (before: Expense): Undo => async () => {
    const answer = await onAnyDay((request) => api.update(before.id, request), requestFrom(before));
    return answer.ok ? undone(answer.data) : failed(answer.problem);
  };

  function undoRemoved(expense: Expense): Undo {
    const add = api.adder();
    return async () => {
      const answer = await addAgain(add, expense, snapshot.budget.expenses ?? undefined);
      return answer.ok ? undone(answer.data, movement("in", expense)) : { problem: answer.problem };
    };
  }

  const undoPlan = (before: number | null): Undo => async () => {
    const answer = await api.setPlan(before);
    return answer.ok ? undone(answer.data) : { problem: answer.problem };
  };

  async function add(request: ExpenseRequest): Promise<Outcome> {
    adder ??= api.adder();
    const { expenses } = snapshot.budget;
    const answer = await adder(request, expenses ?? undefined);
    if (!answer.ok) return failed(answer.problem);
    adder = null;
    // The newest is the first, so this is right also when the others were not known.
    const known = new Set(expenses?.map(({ id }) => id));
    const expense = answer.data.expenses.find((one) => (
      !known.has(one.id) && one.category === request.category && one.amountKm === request.amountKm
      && one.description === request.description && one.dayNumber === request.dayNumber
    ));
    undoLast = expense ? undoAdded(expense) : null;
    const said = message({ kind: "added", expense: expense ?? { id: "", createdAt: "", ...request }, canUndo: undoLast !== null });
    return { problem: null, change: { budget: answer.data, message: said, movement: movement("in", request) } };
  }

  async function update(request: ExpenseRequest, before: Expense): Promise<Outcome> {
    const answer = await api.update(before.id, request);
    if (!answer.ok) return failed(answer.problem);
    undoLast = undoChanged(before);
    return { problem: null, change: { budget: answer.data, message: message({ kind: "changed", expense: { ...before, ...request }, canUndo: true }), movement: null } };
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,

    /** Adds an expense, or changes `expense`. After a problem the form stays open and sends again. */
    save: (request: ExpenseRequest, expense?: Expense) => fromForm(() => (expense ? update(request, expense) : add(request)), expense ? undefined : request),

    remove: (expense: Expense) => fromForm(async () => {
      let answer = await api.remove(expense.id);
      if (!answer.ok && answer.problem.kind === "expense-not-found" && removing === expense.id) answer = await api.read();
      removing = !answer.ok && answer.problem.kind === "unknown" ? expense.id : null;
      if (!answer.ok) return failed(answer.problem);
      undoLast = undoRemoved(expense);
      return { problem: null, change: { budget: answer.data, message: message({ kind: "removed", expense, canUndo: true }), movement: movement("back", expense) } };
    }),

    setPlan: (plannedKm: number | null) => fromForm(async () => {
      const before = snapshot.budget.plannedKm;
      const answer = await api.setPlan(plannedKm);
      if (!answer.ok) return failed(answer.problem);
      undoLast = undoPlan(before);
      return { problem: null, change: { budget: answer.data, message: message({ kind: "plan", plannedKm, canUndo: true }), movement: null } };
    }),

    /** Takes the last change back. Without one there is nothing to do. */
    async undo(): Promise<ChangeResult> {
      const undo = undoLast;
      if (!undo) return snapshot.sending ? "busy" : null;
      return run(async () => {
        const outcome = await undo();
        undoLast = outcome.problem ? undo : null;
        return outcome.problem ? { problem: outcome.problem, change: { message: message({ kind: "not-undone", canUndo: true }) } } : outcome;
      });
    },

    /** The message has been there long enough, and its undo goes with it. */
    dismiss() {
      undoLast = null;
      if (snapshot.message) set({ message: null });
    },

    leaveForm,
    read,
    land,

    /** This budget is on the screen, until the returned function is called. Then its form is gone, and money no longer pours. */
    watch(): () => void {
      away = false;
      return () => {
        away = true;
        formLeft = snapshot.sending;
        leaveForm();
        if (snapshot.movement) land(snapshot.movement.id);
      };
    },

    /** A budget that was read elsewhere. One that is being changed gets a newer one with the answer. */
    replace(next: KnownBudget) {
      if (!snapshot.sending) set({ budget: next });
    },
  };
}

export type BudgetStore = ReturnType<typeof createBudgetStore>;

/* ---------- All budgets ---------- */

export type BudgetsApi = { list(): Promise<Answer<TripBudgetSummary[]>>; trip(tripId: string): BudgetApi };

export type BookSnapshot = {
  /** Every trip as the server lists them, or null until they have been read. */
  rows: readonly TripBudgetSummary[] | null;
  /** Why there is nothing to show at the address that was opened last, or that the session is gone. */
  problem: TripProblem | null;
  /** The trip that the last message is about. It is told on every page, since the trip may have been left by then. */
  told: string | null;
};

/** Without the one field. The other half of the rest syntax would be a variable that nobody uses. */
function omit<T extends object, K extends keyof T>(from: T, field: K): Omit<T, K> {
  const rest: Partial<T> = { ...from };
  delete rest[field];
  return rest as Omit<T, K>;
}

const withoutExpenses = (row: TripBudgetSummary): KnownBudget => ({ ...omit(row, "updatedAt"), expenses: null });

/** Whether two answers know the same about a trip, apart from its expenses. */
function sameSums(left: KnownBudget, right: TripBudgetSummary): boolean {
  const facts = ({ title, startDate, endDate, dayCount, travelers, plannedKm, totalKm, destination, byCategory }: Omit<KnownBudget, "expenses">) => (
    JSON.stringify([title, startDate, endDate, dayCount, travelers, plannedKm, totalKm, destination?.id, byCategory.map(({ amountKm }) => amountKm)])
  );
  return facts(left) === facts(right);
}

export function createBudgetBook(api: BudgetsApi) {
  let snapshot: BookSnapshot = { rows: null, problem: null, told: null };
  const listeners = new Set<() => void>();
  const stores = new Map<string, BudgetStore>();
  /** The trip in the address, or null at that of all budgets. */
  let openedAt: string | null | undefined;
  /** Counts what the budgets have learned, so that an older list never takes it back. */
  let news = 0;
  let listReads = 0;

  function set(change: Partial<BookSnapshot>) {
    snapshot = { ...snapshot, ...change };
    for (const listener of [...listeners]) listener();
  }

  /** There is one message at a time, and with an older one its way back goes too. */
  function tell(tripId: string) {
    const { told } = snapshot;
    set({ told: tripId });
    if (told !== null && told !== tripId) stores.get(told)?.dismiss();
  }

  function keep(budget: KnownBudget) {
    const store = createBudgetStore(budget, api.trip(budget.tripId));
    stores.set(budget.tripId, store);
    let last = store.getSnapshot();
    store.subscribe(() => {
      const before = last;
      last = store.getSnapshot();
      if (last.problem?.kind === "not-found" && before.problem !== last.problem) {
        if (openedAt === null) void readList();
        else if (openedAt === budget.tripId) set({ problem: last.problem });
      }
      if (last.message && last.message !== before.message) tell(budget.tripId);
      if (last.budget === before.budget) return;
      news += 1;
      const summary = omit(last.budget, "expenses");
      // A change to the money does not change the trip, so `updatedAt` stays.
      if (snapshot.rows) set({ rows: snapshot.rows.map((row) => (row.tripId === summary.tripId ? { ...summary, updatedAt: row.updatedAt } : row)) });
      if (before.sending && !last.sending && openedAt === null) void readList();
    });
  }

  async function readList(ahead = false): Promise<void> {
    const own = (listReads += 1);
    const seen = news;
    const answer = await api.list();
    // A later one is on its way, and knows more.
    if (own !== listReads) return;
    if (!answer.ok) {
      if (answer.problem.kind === "session" || (!snapshot.rows && !ahead)) set({ problem: answer.problem });
      return;
    }
    if (seen !== news) return readList(ahead);
    for (const row of answer.data) {
      const store = stores.get(row.tripId);
      if (!store) keep(withoutExpenses(row));
      else if (!sameSums(store.getSnapshot().budget, row)) {
        if (store.getSnapshot().budget.expenses === null) store.replace(withoutExpenses(row));
        else void store.read();
      }
    }
    set({ rows: answer.data, problem: null });
  }

  async function readTrip(tripId: string): Promise<void> {
    const store = stores.get(tripId);
    if (store) await store.read();
    else {
      const answer = await api.trip(tripId).read();
      if (!answer.ok) {
        if (openedAt === tripId) set({ problem: answer.problem });
        return;
      }
      if (!stores.has(tripId)) keep(answer.data);
      set({ problem: null });
    }
    // For the way back to all budgets.
    if (!snapshot.rows) void readList(true);
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    /** The budget of a trip, or null while nothing is known about it. */
    store: (tripId: string): BudgetStore | null => stores.get(tripId) ?? null,
    /** Reads what an address shows: one trip, or all of them for null. What is known already stays on the screen meanwhile. */
    open(tripId: string | null): Promise<void> {
      if (openedAt !== tripId && snapshot.problem) set({ problem: null });
      openedAt = tripId;
      return tripId === null ? readList() : readTrip(tripId);
    },
  };
}
