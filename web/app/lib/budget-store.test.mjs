import assert from "node:assert/strict";
import test from "node:test";
import { createExpenseAdder, EXPENSE_CATEGORIES } from "./budget.ts";
import { addAgain, createBudgetBook, createBudgetStore } from "./budget-store.ts";

const LUNCH = { category: "food", amountKm: 28, description: "Ćevapi", dayNumber: 1 };
const RAFTING = { category: "activities", amountKm: 86.5, description: "Rafting", dayNumber: 2 };

/**
 * The server with one trip of three days, which has lunch. `fates` say what happens to the requests in their order:
 * "ok" (when none is left), "unsent" (never got there), "lost" (done, but the answer got lost), or a problem of its own.
 */
function server(...fates) {
  const calls = [];
  const state = { dayCount: 3, plannedKm: 800, expenses: [{ id: "lunch", ...LUNCH, createdAt: "" }] };
  let ids = 0;
  let gate = null;
  const budget = () => ({
    tripId: "t", title: "Hercegovina", startDate: null, endDate: null, dayCount: state.dayCount, travelers: 2, destination: null,
    plannedKm: state.plannedKm,
    totalKm: state.expenses.reduce((sum, { amountKm }) => sum + amountKm, 0),
    byCategory: EXPENSE_CATEGORIES.map((category) => ({
      category, amountKm: state.expenses.filter((expense) => expense.category === category).reduce((sum, { amountKm }) => sum + amountKm, 0),
    })),
    expenses: [...state.expenses],
  });
  const request = (name, work) => async (...args) => {
    calls.push(name);
    if (gate) await gate;
    const fate = fates.shift() ?? "ok";
    if (typeof fate === "object") return { ok: false, problem: fate };
    if (fate === "unsent") return { ok: false, problem: { kind: "unknown" } };
    const kind = work(...args);
    if (fate === "lost") return { ok: false, problem: { kind: "unknown" } };
    return kind ? { ok: false, problem: { kind } } : { ok: true, data: budget() };
  };
  const has = (id) => state.expenses.some((expense) => expense.id === id);
  const noDay = ({ dayNumber }) => dayNumber !== null && dayNumber > state.dayCount;
  const api = {
    read: request("read", () => null),
    send: request("send", (expense) => {
      if (noDay(expense)) return "day-not-found";
      state.expenses = [{ id: `new${++ids}`, ...expense, createdAt: "" }, ...state.expenses];
    }),
    update: request("update", (id, expense) => {
      if (!has(id)) return "expense-not-found";
      if (noDay(expense)) return "day-not-found";
      state.expenses = state.expenses.map((one) => (one.id === id ? { ...one, ...expense } : one));
    }),
    remove: request("remove", (id) => {
      if (!has(id)) return "expense-not-found";
      state.expenses = state.expenses.filter((expense) => expense.id !== id);
    }),
    setPlan: request("plan", (plannedKm) => { state.plannedKm = plannedKm; }),
  };
  return {
    calls, state, budget,
    api: { ...api, adder: () => createExpenseAdder(api) },
    /** What was written down, the newest first. */
    spent: () => state.expenses.map(({ category, amountKm, description, dayNumber }) => ({ category, amountKm, description, dayNumber })),
    /** Holds every answer back until the returned function is called. */
    hold() {
      let open;
      gate = new Promise((resolve) => { open = resolve; });
      return () => { gate = null; open(); };
    },
  };
}

function opened(...fates) {
  const remote = server(...fates);
  const store = createBudgetStore(remote.budget(), remote.api);
  return { remote, store, now: store.getSnapshot, lunch: remote.budget().expenses[0] };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
const pour = ({ movement }) => movement && [movement.direction, movement.category, movement.amountKm];

test("money is shown, said and poured only when the server has it", async () => {
  const { remote, store, now } = opened();
  const answer = remote.hold();
  const saving = store.save(RAFTING);
  assert.deepEqual([now().sending, now().budget.totalKm, now().message, now().movement], [true, 28, null, null]);
  answer();
  assert.equal(await saving, null);
  assert.deepEqual([now().sending, now().budget.totalKm, pour(now())], [false, 114.5, ["in", "activities", 86.5]]);
  const { kind, expense, canUndo } = now().message;
  assert.deepEqual([kind, expense.id, expense.amountKm, canUndo], ["added", "new1", 86.5, true]);
});

test("everything that a change brings is told at once", async () => {
  const { store, now } = opened();
  const seen = [];
  store.subscribe(() => seen.push([now().sending, now().budget.totalKm, now().message?.kind]));
  await store.save(RAFTING);
  assert.deepEqual(seen, [[true, 28, undefined], [false, 114.5, "added"]]);
});

test("changes go one at a time, so a second click sends nothing", async () => {
  const { remote, store, lunch } = opened();
  const answer = remote.hold();
  const saving = store.save(RAFTING);
  const others = await Promise.all([store.save(RAFTING), store.remove(lunch), store.setPlan(500), store.undo()]);
  assert.deepEqual(others, ["busy", "busy", "busy", "busy"]);
  answer();
  await saving;
  assert.deepEqual(remote.calls, ["send"]);
});

test("an added expense is undone by deleting it, and the money pours back", async () => {
  const { remote, store, now } = opened();
  await store.save(RAFTING);
  const { id } = now().movement;
  assert.equal(await store.undo(), null);
  assert.deepEqual(remote.spent(), [LUNCH]);
  assert.deepEqual([now().message, now().budget.totalKm, pour(now())], [null, 28, ["back", "activities", 86.5]]);
  assert.notEqual(now().movement.id, id);
});

test("a changed expense gets its old values back, and nothing pours", async () => {
  const { remote, store, now, lunch } = opened();
  await store.save({ ...LUNCH, category: "other", amountKm: 30, dayNumber: 3 }, lunch);
  assert.deepEqual([now().message.kind, now().message.canUndo, now().movement, now().budget.totalKm], ["changed", true, null, 30]);
  await store.undo();
  assert.deepEqual(remote.spent(), [LUNCH]);
  assert.deepEqual([now().message, now().movement], [null, null]);
});

test("a deleted expense is written down again, with its day", async () => {
  const { remote, store, now, lunch } = opened();
  await store.remove(lunch);
  assert.deepEqual([now().message.kind, now().message.expense, pour(now())], ["removed", lunch, ["back", "food", 28]]);
  await store.undo();
  assert.deepEqual(remote.spent(), [LUNCH]);
  assert.deepEqual([now().message, pour(now())], [null, ["in", "food", 28]]);
});

test("a plan is undone to the one before it, also when there was none", async () => {
  const { remote, store, now } = opened();
  await store.setPlan(500);
  assert.deepEqual([now().message.kind, now().message.plannedKm, now().movement, now().budget.plannedKm], ["plan", 500, null, 500]);
  await store.undo();
  assert.equal(remote.state.plannedKm, 800);
  await store.setPlan(null);
  assert.equal(now().message.plannedKm, null);
  await store.setPlan(900);
  await store.undo();
  assert.equal(remote.state.plannedKm, null);
});

test("two clicks on undo are one", async () => {
  const { remote, store, now, lunch } = opened();
  await store.remove(lunch);
  assert.deepEqual(await Promise.all([store.undo(), store.undo()]), [null, "busy"]);
  assert.equal(await store.undo(), null);
  assert.deepEqual(remote.spent(), [LUNCH]);
  assert.equal(now().message, null);
});

test("an undo whose answer was lost does not add the expense twice", async () => {
  const lost = opened("ok", "lost");
  await lost.store.remove(lost.lunch);
  assert.equal(await lost.store.undo(), null);
  assert.deepEqual(lost.remote.spent(), [LUNCH]);

  const silent = opened("ok", "lost", "unsent");
  await silent.store.remove(silent.lunch);
  assert.deepEqual(await silent.store.undo(), { kind: "unsure" });
  assert.deepEqual([silent.now().message.kind, silent.now().message.canUndo, silent.now().budget.totalKm], ["not-undone", true, 0]);
  assert.equal(await silent.store.undo(), null);
  assert.deepEqual(silent.remote.spent(), [LUNCH]);
  assert.deepEqual(pour(silent.now()), ["in", "food", 28]);
});

test("a failed undo says so and can be tried again", async () => {
  const { remote, store, now } = opened("ok", "unsent");
  await store.save(RAFTING);
  const [said] = [now().message.id];
  assert.deepEqual(await store.undo(), { kind: "unknown" });
  assert.deepEqual([now().message.kind, now().message.canUndo, now().budget.totalKm], ["not-undone", true, 114.5]);
  assert.notEqual(now().message.id, said);
  assert.equal(await store.undo(), null);
  assert.deepEqual(remote.spent(), [LUNCH]);
});

test("deleting what an undo already deleted, or somebody else, is done", async () => {
  const { remote, store, now } = opened("ok", "lost");
  await store.save(RAFTING);
  await store.undo();
  assert.equal(now().message.kind, "not-undone");
  assert.equal(await store.undo(), null);
  assert.deepEqual([now().message, now().budget.totalKm], [null, 28]);
  assert.deepEqual(remote.calls, ["send", "remove", "remove", "read"]);
});

test("an undo on a day that is gone keeps the money, without the day", async () => {
  const removed = opened();
  await removed.store.save({ ...LUNCH, dayNumber: 3 }, removed.lunch);
  await removed.store.remove(removed.now().budget.expenses[0]);
  removed.remote.state.dayCount = 2;
  assert.equal(await removed.store.undo(), null);
  assert.deepEqual(removed.remote.spent(), [{ ...LUNCH, dayNumber: null }]);

  const changed = opened();
  await changed.store.save({ ...LUNCH, dayNumber: 3 }, changed.lunch);
  await changed.store.save({ ...LUNCH, amountKm: 30, dayNumber: 1 }, changed.now().budget.expenses[0]);
  changed.remote.state.dayCount = 2;
  assert.equal(await changed.store.undo(), null);
  assert.deepEqual(changed.remote.spent(), [{ ...LUNCH, dayNumber: null }]);
});

test("a lost answer never adds an expense twice, however many times it is sent", async () => {
  const { remote, store, now } = opened("lost", "unsent");
  assert.deepEqual(await store.save(RAFTING), { kind: "unsure" });
  assert.deepEqual([now().sending, now().budget.totalKm, now().message, now().movement], [false, 28, null, null]);
  assert.equal(await store.save(RAFTING), null);
  assert.deepEqual(remote.spent(), [RAFTING, LUNCH]);
  assert.deepEqual([now().message.kind, now().message.expense.id, pour(now())], ["added", "new1", ["in", "activities", 86.5]]);
});

test("a second expense like the first one is a new expense", async () => {
  const { remote, store, now } = opened();
  await store.save(RAFTING);
  await store.save(RAFTING);
  assert.equal(now().message.expense.id, "new2");
  await store.undo();
  assert.deepEqual(remote.budget().expenses.map(({ id }) => id), ["new1", "lunch"]);
});

test("an expense that is found and then corrected is added once, with its last amount", async () => {
  const { remote, store, now } = opened("lost", "unsent");
  await store.save(RAFTING);
  assert.equal(await store.save({ ...RAFTING, amountKm: 90 }), null);
  assert.deepEqual(remote.spent(), [{ ...RAFTING, amountKm: 90 }, LUNCH]);
  assert.deepEqual([now().message.kind, pour(now())], ["added", ["in", "activities", 90]]);
});

test("a form that is left after a lost answer shows what the server has, and the next one starts anew", async () => {
  const { remote, store, now } = opened("lost", "unsent");
  await store.save(RAFTING);
  store.leaveForm();
  await settled();
  assert.deepEqual([now().budget.totalKm, now().sending], [114.5, false]);
  const other = { ...RAFTING, amountKm: 12, description: null };
  await store.save(other);
  assert.deepEqual(remote.spent(), [other, RAFTING, LUNCH]);
});

test("a form that is left without a doubt asks for nothing", async () => {
  const { remote, store } = opened({ kind: "expense-limit" });
  store.leaveForm();
  assert.deepEqual(await store.save(RAFTING), { kind: "expense-limit" });
  store.leaveForm();
  await settled();
  assert.deepEqual(remote.calls, ["send"]);
});

test("an answer that is older than the next change is dropped", async () => {
  const { remote, store, now, lunch } = opened("unsent");
  await store.remove(lunch);
  const stale = remote.budget();
  let answer;
  remote.api.read = () => new Promise((resolve) => { answer = () => resolve({ ok: true, data: stale }); });
  store.leaveForm();
  await store.save(RAFTING);
  answer();
  await settled();
  assert.equal(now().budget.totalKm, 114.5);
});

test("an expense that was deleted elsewhere closes the form, and the budget is read again", async () => {
  for (const change of [(store, lunch) => store.save({ ...LUNCH, amountKm: 5 }, lunch), (store, lunch) => store.remove(lunch)]) {
    const { remote, store, now, lunch } = opened();
    remote.state.expenses = [];
    remote.state.plannedKm = 300;
    assert.equal(await change(store, lunch), null);
    assert.deepEqual([now().message.kind, now().message.canUndo, now().budget.plannedKm, now().budget.totalKm], ["expense-gone", false, 300, 0]);
    assert.equal(now().movement, null);
    assert.equal(await store.undo(), null);
    assert.equal(remote.calls.length, 2);
  }
});

test("when the budget cannot be read after that, the form stays with the reason", async () => {
  const { remote, store, now, lunch } = opened("ok", "unsent");
  remote.state.expenses = [];
  assert.deepEqual(await store.remove(lunch), { kind: "unknown" });
  assert.deepEqual([now().message, now().sending], [null, false]);
});

test("a deletion whose answer was lost is still one that can be undone", async () => {
  const { remote, store, now, lunch } = opened("lost");
  assert.deepEqual(await store.remove(lunch), { kind: "unknown" });
  assert.equal(await store.remove(lunch), null);
  assert.deepEqual([now().message.kind, pour(now()), now().budget.totalKm], ["removed", ["back", "food", 28], 0]);
  await store.undo();
  assert.deepEqual(remote.spent(), [LUNCH]);
});

test("a day that is gone keeps the form open with the new days", async () => {
  const { remote, store, now, lunch } = opened();
  remote.state.dayCount = 1;
  assert.deepEqual(await store.save(RAFTING), { kind: "day-not-found" });
  assert.deepEqual([now().budget.dayCount, now().message, now().movement], [1, null, null]);
  assert.deepEqual(await store.save({ ...LUNCH, dayNumber: 2 }, lunch), { kind: "day-not-found" });
  assert.equal(await store.save({ ...RAFTING, dayNumber: null }), null);
  assert.deepEqual(remote.spent(), [{ ...RAFTING, dayNumber: null }, LUNCH]);
});

test("any other reason is passed on and changes nothing", async () => {
  for (const kind of ["session", "not-found", "invalid", "unknown"]) {
    const { store, now, lunch } = opened({ kind }, { kind }, { kind });
    const before = now().budget;
    assert.deepEqual(await store.save({ ...LUNCH, amountKm: 5 }, lunch), { kind });
    assert.deepEqual(await store.remove(lunch), { kind });
    assert.deepEqual(await store.setPlan(5), { kind });
    assert.deepEqual([now().budget, now().message, now().sending], [before, null, false]);
  }
});

test("a message that has gone takes its undo with it, unless the undo is under way", async () => {
  const { remote, store, now, lunch } = opened("ok", "unsent");
  await store.remove(lunch);
  const undoing = store.undo();
  store.dismiss();
  assert.equal(now().message, null);
  await undoing;
  assert.deepEqual([now().message.kind, now().message.canUndo], ["not-undone", true]);
  store.dismiss();
  assert.equal(await store.undo(), null);
  assert.deepEqual([now().message, remote.calls.filter((name) => name === "send").length], [null, 1]);
});

test("a budget from elsewhere replaces the shown one, but never one that is being changed", async () => {
  const { remote, store, now } = opened();
  store.replace({ ...remote.budget(), plannedKm: 100 });
  assert.equal(now().budget.plannedKm, 100);
  const answer = remote.hold();
  const saving = store.save(RAFTING);
  store.replace({ ...remote.budget(), plannedKm: 5 });
  assert.equal(now().budget.plannedKm, 100);
  answer();
  await saving;
  assert.deepEqual([now().budget.plannedKm, now().budget.totalKm], [800, 114.5]);
});

test("a listener that has left hears nothing", async () => {
  const { store } = opened();
  let heard = 0;
  const leave = store.subscribe(() => { heard += 1; });
  leave();
  await store.setPlan(5);
  assert.equal(heard, 0);
});

test("undoing a change of an expense that was deleted since says that it is gone", async () => {
  const { remote, store, now, lunch } = opened();
  await store.save({ ...LUNCH, amountKm: 30 }, lunch);
  remote.state.expenses = [];
  assert.equal(await store.undo(), null);
  assert.deepEqual([now().message.kind, now().message.canUndo, now().budget.totalKm], ["expense-gone", false, 0]);
});

test("without anything to undo nothing even starts", async () => {
  const { store } = opened();
  let heard = 0;
  store.subscribe(() => { heard += 1; });
  assert.equal(await store.undo(), null);
  assert.equal(heard, 0);
});

/* ---------- A budget without its expenses ---------- */

/** A trip as the list of all budgets knows it. */
const summaryOf = (budget) => Object.fromEntries(Object.entries(budget).filter(([name]) => name !== "expenses"));
function fromList(...fates) {
  const remote = server(...fates);
  const store = createBudgetStore({ ...summaryOf(remote.budget()), expenses: null }, remote.api);
  return { remote, store, now: store.getSnapshot, lunch: remote.budget().expenses[0] };
}

test("the expenses are read only when somebody asks for them", async () => {
  const { remote, store, now } = fromList();
  await settled();
  assert.deepEqual([remote.calls, now().budget.expenses], [[], null]);
  await store.read();
  assert.deepEqual([remote.calls, now().budget.expenses.map(({ id }) => id)], [["read"], ["lunch"]]);
});

test("an expense is added and taken back also when the others are not known", async () => {
  const { remote, store, now } = fromList();
  await store.save(LUNCH);
  assert.equal(now().message.expense.id, "new1", "the newest of two that say the same");
  assert.deepEqual(now().budget.expenses.map(({ id }) => id), ["new1", "lunch"]);
  await store.undo();
  assert.deepEqual(remote.budget().expenses.map(({ id }) => id), ["lunch"]);
});

test("expenses that cannot be read say why, and a new try forgets it", async () => {
  const { store, now } = fromList("unsent");
  await store.read();
  assert.deepEqual([now().problem, now().budget.expenses], [{ kind: "unknown" }, null]);
  await store.read();
  assert.deepEqual([now().problem, now().budget.expenses.length], [null, 1]);
});

test("a second look that fails leaves what is there, unless the trip or the session is gone", async () => {
  const { store, now } = opened("unsent", { kind: "not-found" });
  await store.read();
  assert.deepEqual([now().problem, now().budget.expenses.length], [null, 1]);
  await store.read();
  assert.deepEqual(now().problem, { kind: "not-found" });
});

test("a budget that was read before a change is not shown after it", async () => {
  const { remote, store, now } = opened();
  const stale = remote.budget();
  let answer;
  remote.api.read = () => new Promise((resolve) => { answer = () => resolve({ ok: true, data: stale }); });
  const reading = store.read();
  await store.save(RAFTING);
  answer();
  await reading;
  assert.equal(now().budget.totalKm, 114.5);
});

test("money that has arrived does not pour again", async () => {
  const { store, now } = opened();
  await store.save(RAFTING);
  const { id } = now().movement;
  store.land(id - 1);
  assert.equal(now().movement?.id, id, "an earlier one that arrives late changes nothing");
  store.land(id);
  assert.equal(now().movement, null);
  assert.equal(now().message.kind, "added");
});

for (const when of ["while the change is on its way", "after it"]) {
  test(`a change that is refused does not leave the band without its expenses: they were read ${when}`, async () => {
    const { remote, store, now } = fromList("ok", { kind: "expense-limit" });
    const { read } = remote.api;
    let answer;
    remote.api.read = () => new Promise((resolve) => { answer = () => resolve({ ok: true, data: remote.budget() }); });
    const reading = store.read();
    remote.api.read = read;
    const refuse = remote.hold();
    const saving = store.save(RAFTING);
    if (when === "after it") refuse();
    if (when === "after it") await saving;
    answer();
    await settled();
    refuse();
    assert.deepEqual(await saving, { kind: "expense-limit" });
    await reading;
    await settled();
    assert.deepEqual(now().budget.expenses?.map(({ id }) => id), ["lunch"]);
  });
}

/* ---------- Somebody goes on to another trip ---------- */

test("a save that fails after its form was left is told, with what it was", async () => {
  const { remote, store, now } = opened({ kind: "expense-limit" });
  const leave = store.watch();
  const refuse = remote.hold();
  const saving = store.save(RAFTING);
  leave();
  refuse();
  await saving;
  const { kind, expense, canUndo } = now().message;
  assert.deepEqual([kind, expense.amountKm, expense.category, canUndo], ["not-saved", 86.5, "activities", false]);
});

test("it is told also when somebody came back in the meantime, because the form is gone", async () => {
  const { remote, store, now, lunch } = opened("unsent");
  const leave = store.watch();
  const refuse = remote.hold();
  const removing = store.remove(lunch);
  leave();
  store.watch();
  refuse();
  await removing;
  assert.deepEqual([now().message.kind, now().message.expense], ["not-saved", undefined]);
});

test("a form that is still there says itself what went wrong", async () => {
  const { store, now } = opened({ kind: "expense-limit" });
  store.watch();
  await store.save(RAFTING);
  assert.equal(now().message, null);
});

test("after a lost answer to a form that was left, the page shows what the server has", async () => {
  const { remote, store, now, lunch } = opened("lost");
  const leave = store.watch();
  const answer = remote.hold();
  const saving = store.save({ ...LUNCH, amountKm: 5 }, lunch);
  leave();
  answer();
  await saving;
  await settled();
  assert.deepEqual([now().message.kind, now().budget.totalKm, now().sending], ["not-saved", 5, false]);
});

test("money pours only where somebody sees it", async () => {
  const { remote, store, now } = opened();
  const leave = store.watch();
  const answer = remote.hold();
  const saving = store.save(RAFTING);
  leave();
  answer();
  await saving;
  assert.deepEqual([now().message.kind, now().message.canUndo, now().movement], ["added", true, null]);
  await store.undo();
  assert.equal(now().movement, null);
  store.watch();
  await store.save(RAFTING);
  assert.deepEqual(pour(now()), ["in", "activities", 86.5]);
});

test("money on its way has arrived once nobody looks", async () => {
  const { store, now } = opened();
  const leave = store.watch();
  await store.save(RAFTING);
  leave();
  assert.deepEqual([now().movement, now().message.kind], [null, "added"]);
});

test("a deleted expense is added again without its day, if that is gone", async () => {
  const remote = server();
  const [lunch] = remote.budget().expenses;
  remote.state.expenses = [];
  remote.state.dayCount = 0;
  const answer = await addAgain(remote.api.adder(), lunch);
  assert.equal(answer.ok, true);
  assert.deepEqual(remote.spent(), [{ ...LUNCH, dayNumber: null }]);
});

/* ---------- All budgets ---------- */

/** Trips "a", "b" and "c", each with a server of its own. The list has fates too. */
function library(...listFates) {
  const servers = Object.fromEntries(["a", "b", "c"].map((id) => [id, server()]));
  const calls = [];
  const gates = [];
  const budgetOf = (id) => ({ ...servers[id].budget(), tripId: id, title: id });
  const rows = () => Object.keys(servers).map((id) => ({ ...summaryOf(budgetOf(id)), updatedAt: `2026-12-0${"abc".indexOf(id) + 1}T10:00:00Z` }));
  const own = (id) => {
    const wrap = (work) => async (...args) => {
      const answer = await work(...args);
      return answer.ok ? { ok: true, data: { ...answer.data, tripId: id, title: id } } : answer;
    };
    const { api } = servers[id];
    return { read: wrap(() => api.read()), update: wrap(api.update), remove: wrap(api.remove), setPlan: wrap(api.setPlan), adder: () => wrap(api.adder()) };
  };
  const book = createBudgetBook({
    async list() {
      calls.push("list");
      const data = rows();
      if (gates.length > 0) await gates.shift();
      const fate = listFates.shift() ?? "ok";
      return fate === "ok" ? { ok: true, data } : { ok: false, problem: { kind: fate } };
    },
    trip: (id) => servers[id] ? own(id) : { read: async () => ({ ok: false, problem: { kind: "not-found" } }) },
  });
  const holdList = () => { let open; gates.push(new Promise((resolve) => { open = resolve; })); return open; };
  return { servers, calls, book, now: book.getSnapshot, holdList, row: (id) => book.getSnapshot().rows.find(({ tripId }) => tripId === id) };
}

test("the list brings a budget for every trip, without their expenses", async () => {
  const { book, now, servers } = library();
  assert.deepEqual([now().rows, book.store("a")], [null, null]);
  await book.open(null);
  assert.deepEqual(now().rows.map(({ tripId }) => tripId), ["a", "b", "c"]);
  assert.equal(book.store("b").getSnapshot().budget.expenses, null);
  assert.deepEqual(servers.b.calls, []);
});

test("the answer to a change takes the place of its row, which keeps when the trip was changed, and the list is read again", async () => {
  const { book, calls, row, now, holdList } = library();
  await book.open(null);
  const before = now().rows;
  const answer = holdList();
  await book.store("b").save(RAFTING);
  assert.deepEqual([row("b").totalKm, row("b").updatedAt, "expenses" in row("b")], [114.5, "2026-12-02T10:00:00Z", false]);
  assert.equal(row("a"), before[0]);
  assert.deepEqual(calls, ["list", "list"]);
  answer();
  await settled();
  assert.equal(row("b").totalKm, 114.5);
});

test("a list that was read before a change is read once more instead of being shown", async () => {
  const { book, calls, row, holdList } = library();
  await book.open(null);
  const answer = holdList();
  void book.open(null);
  await book.store("a").setPlan(5);
  answer();
  await settled();
  await settled();
  assert.equal(row("a").plannedKm, 5);
  assert.ok(calls.length >= 3);
});

test("what changed elsewhere comes with the list, and with the expenses where they are known", async () => {
  const { book, servers, row } = library();
  await book.open(null);
  await book.store("a").read();
  for (const id of ["a", "b"]) servers[id].state.expenses = [];
  await book.open(null);
  await settled();
  assert.deepEqual([row("a").totalKm, row("b").totalKm], [0, 0]);
  assert.deepEqual(book.store("a").getSnapshot().budget.expenses, []);
  assert.equal(book.store("b").getSnapshot().budget.expenses, null);
  assert.equal(book.store("b").getSnapshot().budget.totalKm, 0);
});

test("a trip opened by its address brings its budget, and then the list for the way back", async () => {
  const { book, calls, now } = library();
  await book.open("b");
  assert.equal(book.store("b").getSnapshot().budget.expenses.length, 1);
  await settled();
  assert.deepEqual([calls, now().rows.length], [["list"], 3]);
  await book.open("c");
  await settled();
  assert.deepEqual([calls, book.store("c").getSnapshot().budget.expenses.length], [["list"], 1]);
});

test("on the page of a trip a change does not read the list", async () => {
  const { book, calls, row } = library();
  await book.open("b");
  await settled();
  await book.store("b").setPlan(5);
  await settled();
  assert.deepEqual([calls, row("b").plannedKm], [["list"], 5]);
});

test("a list or a trip that is not there says so only at its own address", async () => {
  const { book, now } = library("unknown", "ok");
  await book.open(null);
  assert.deepEqual([now().problem, now().rows], [{ kind: "unknown" }, null]);
  await book.open("gone");
  assert.deepEqual(now().problem, { kind: "not-found" });
  await book.open(null);
  assert.deepEqual([now().problem, now().rows.length], [null, 3]);
});

test("a list that cannot be read again stays as it is, but the end of a session is always told", async () => {
  const { book, now } = library("ok", "unknown", "session");
  await book.open(null);
  await book.open(null);
  assert.deepEqual([now().problem, now().rows.length], [null, 3]);
  await book.open(null);
  assert.deepEqual(now().problem, { kind: "session" });
});

test("a list that was only fetched ahead fails in silence", async () => {
  const { book, now } = library("unknown");
  await book.open("a");
  await settled();
  assert.deepEqual([now().problem, now().rows], [null, null]);
});

test("a trip that is gone says so at its address also when its budget is known", async () => {
  const { book, servers, now } = library();
  await book.open(null);
  servers.b.api.read = async () => ({ ok: false, problem: { kind: "not-found" } });
  await book.open("b");
  assert.deepEqual(now().problem, { kind: "not-found" });
  await book.open(null);
  assert.equal(now().problem, null);
  await book.open("b");
  assert.deepEqual(now().problem, { kind: "not-found" });
});

test("the last message is the one that is told, whichever trip it is about", async () => {
  const { book, now } = library();
  await book.open(null);
  assert.equal(now().told, null);
  await book.store("a").save(RAFTING);
  assert.equal(now().told, "a");
  await book.store("b").setPlan(5);
  assert.equal(now().told, "b");
  assert.equal(book.store("a").getSnapshot().message, null, "with its way back gone, it does not wait for somebody to return");
  assert.equal(book.store("b").getSnapshot().message.kind, "plan");
});
