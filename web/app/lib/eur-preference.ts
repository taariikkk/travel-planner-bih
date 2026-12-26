const KEY = "travelPlanner.showEur";

export type EurPreference = {
  subscribe(listener: () => void): () => void;
  get(): boolean;
  set(on: boolean): void;
};

/**
 * Whether EUR stands beside KM, remembered by the browser. `storage` is a function because a browser that blocks
 * storage throws as soon as it is touched; the choice then lasts as long as the page.
 */
export function createEurPreference(storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">): EurPreference {
  const listeners = new Set<() => void>();
  let on: boolean | null = null;

  function read(): boolean {
    try {
      return storage().getItem(KEY) === "1";
    } catch {
      return false;
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    get: () => (on ??= read()),
    set(next) {
      on = next;
      try {
        if (next) storage().setItem(KEY, "1");
        else storage().removeItem(KEY);
      } catch {
        // Kept for this page only.
      }
      for (const listener of listeners) listener();
    },
  };
}
