// Lets the browser's own "back" close something that covers the page, such as the map on a phone, instead of leaving
// the page. No runtime imports: node's test runner loads this file as it is.

type History = Pick<globalThis.History, "state" | "pushState" | "back">;
type HistoryEvents = {
  addEventListener(type: "popstate", listener: () => void): void;
  removeEventListener(type: "popstate", listener: () => void): void;
};

/** A browser that holds back `history.back()` must not leave the page covered. */
const FALLBACK_MS = 400;

/** `onClose` runs once however the entry is closed: by "back", by `close` or because the browser ignored it. */
export function createBackEntry(history: History, events: HistoryEvents, onClose: () => void) {
  let state: "closed" | "open" | "closing" = "closed";
  let fallback: ReturnType<typeof setTimeout> | undefined;

  function forget() {
    state = "closed";
    clearTimeout(fallback);
    events.removeEventListener("popstate", finish);
  }

  function finish() {
    forget();
    onClose();
  }

  return {
    open() {
      if (state !== "closed") return;
      state = "open";
      // Next tells its own entries by what is in their state. Going back to one without it would reload the page.
      history.pushState(history.state, "");
      events.addEventListener("popstate", finish);
    },

    close() {
      if (state !== "open") return;
      state = "closing";
      history.back();
      fallback = setTimeout(finish, FALLBACK_MS);
    },

    /** The page is being left. */
    dispose: forget,
  };
}
