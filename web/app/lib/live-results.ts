// Results that follow a choice while it is being made: the first question is asked at once, a quick run of changes waits for
// its end, and an answer to an earlier choice is never seen. No runtime imports: node's test runner loads this file as it is.

export type LiveSnapshot<R> = {
  /** `searching` only while there is nothing to show yet. */
  status: "idle" | "searching" | "done" | "error";
  results: readonly R[];
  /** The results belong to the choice before this one; the new ones are on their way. */
  stale: boolean;
  /** The session is over: the page has to send the traveller to the login. */
  expired: boolean;
};

export type LiveAnswer<R> = { ok: true; data: readonly R[] } | { ok: false; expired: boolean };

export type LiveOptions<Q, R> = {
  /** Rejects only when it was aborted. */
  ask(question: Q, signal: AbortSignal): Promise<LiveAnswer<R>>;
  /** Two questions with the same key have the same answer. */
  keyOf(question: Q): string;
  /** How long a change waits for the next one, once there is something on the screen. */
  delayMs: number;
};

const NOTHING = { status: "idle", results: [], stale: false, expired: false } as const;

export function createLiveResults<Q, R>({ ask, keyOf, delayMs }: LiveOptions<Q, R>) {
  let snapshot: LiveSnapshot<R> = NOTHING;
  const listeners = new Set<() => void>();
  let wanted: { question: Q; key: string } | null = null;
  /** The key of the results on the screen. */
  let shown: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | null = null;

  function set(next: LiveSnapshot<R>) {
    const same = (Object.keys(next) as (keyof LiveSnapshot<R>)[]).every((field) => next[field] === snapshot[field]);
    if (same) return;
    snapshot = next;
    for (const listener of [...listeners]) listener();
  }

  function stop() {
    clearTimeout(timer);
    request?.abort();
    request = null;
  }

  function send() {
    if (!wanted) return;
    const { question, key } = wanted;
    const controller = new AbortController();
    request = controller;
    ask(question, controller.signal).then((answer) => {
      if (controller.signal.aborted) return;
      shown = answer.ok ? key : null;
      set(answer.ok ? { status: "done", results: answer.data, stale: false, expired: false } : { status: "error", results: [], stale: false, expired: answer.expired });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) throw error;
    });
  }

  /** What the page should show now, or null while nothing is picked. */
  function show(question: Q | null) {
    if (question === null) {
      stop();
      wanted = shown = null;
      set(NOTHING);
      return;
    }
    const key = keyOf(question);
    if (key === wanted?.key) return;
    stop();
    wanted = { question, key };
    if (key === shown) {
      set({ ...snapshot, stale: false });
      return;
    }
    const first = snapshot.status === "idle" || snapshot.status === "error";
    set(shown === null ? { ...NOTHING, status: "searching" } : { ...snapshot, stale: true });
    if (first) send();
    else timer = setTimeout(send, delayMs);
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    show,
    retry() {
      if (snapshot.status !== "error") return;
      set({ ...NOTHING, status: "searching" });
      send();
    },
    /** Stops the work. It can be used again afterwards. */
    dispose() {
      stop();
      wanted = shown = null;
      snapshot = NOTHING;
    },
  };
}
