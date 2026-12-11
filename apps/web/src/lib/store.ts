// IndexedDB persistence. One database per store: idb-keyval opens a single object store per DB.
import type { ReviewEvent } from "@flashcards/schema";
import { clear, createStore, entries, get, set, setMany } from "idb-keyval";

export interface StoredEvent {
  e: ReviewEvent;
  /** true once the server acknowledged it (SyncResponse.accepted or pulled from the server). */
  synced: boolean;
}

export interface EventStore {
  all(): Promise<Array<StoredEvent>>;
  put(items: ReadonlyArray<StoredEvent>): Promise<void>;
  getMeta(key: string): Promise<string | undefined>;
  setMeta(key: string, value: string | undefined): Promise<void>;
  /** Drop every event of this log. */
  clear(): Promise<void>;
}

/**
 * The signed-out log is `flashcards-events`; an account that is not this device's owner gets its
 * own `flashcards-events:<sub>` (meta keys prefixed with `<sub>:`), so logs never mix.
 */
export function idbEventStore(account?: string): EventStore {
  const events = createStore(
    account ? `flashcards-events:${account}` : "flashcards-events",
    "events",
  );
  const meta = createStore("flashcards-meta", "meta");
  const k = (key: string) => (account ? `${account}:${key}` : key);
  return {
    all: async () => (await entries<string, StoredEvent>(events)).map(([, v]) => v),
    put: (items) =>
      setMany(
        items.map((i) => [i.e.id, i]),
        events,
      ),
    getMeta: (key) => get<string>(k(key), meta),
    setMeta: (key, value) => set(k(key), value, meta),
    clear: () => clear(events),
  };
}

/** Used when IndexedDB is unavailable (some private modes) and in unit tests. */
export function memoryEventStore(initial: ReadonlyArray<StoredEvent> = []): EventStore {
  const events = new Map(initial.map((i) => [i.e.id, i]));
  const meta = new Map<string, string | undefined>();
  return {
    all: async () => [...events.values()],
    put: async (items) => {
      for (const i of items) {
        events.set(i.e.id, i);
      }
    },
    getMeta: async (key) => meta.get(key),
    setMeta: async (key, value) => {
      meta.set(key, value);
    },
    clear: async () => {
      events.clear();
    },
  };
}
