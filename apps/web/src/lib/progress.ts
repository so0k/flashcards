// The local event log and everything derived from it, as an external store for React.
import type { ReviewEvent } from "@flashcards/schema";
import { getScheduler, replay, sortEvents } from "./fsrs.ts";
import type { CardProgress, Scheduler } from "./fsrs.ts";
import { memoryEventStore } from "./store.ts";
import type { EventStore, StoredEvent } from "./store.ts";

export interface ProgressSnapshot {
  status: "loading" | "ready";
  /** false when IndexedDB failed and progress lives in memory only. */
  persistent: boolean;
  events: ReadonlyArray<ReviewEvent>;
  progress: ReadonlyMap<string, CardProgress>;
  unsynced: number;
  scheduler: Scheduler | undefined;
}

export class ProgressStore {
  private items = new Map<string, StoredEvent>();
  private listeners = new Set<() => void>();
  private snap: ProgressSnapshot = {
    status: "loading",
    persistent: true,
    events: [],
    progress: new Map(),
    unsynced: 0,
    scheduler: undefined,
  };
  private loading: Promise<void> | undefined;

  private store: EventStore;
  /** Which log is loaded: "device" or the account `sub` with its own log. */
  private key: string;
  constructor(store: EventStore, key = "device") {
    this.store = store;
    this.key = key;
  }

  get logKey() {
    return this.key;
  }

  /** Switch to another event log (sign-in/out). The old log stays in IndexedDB untouched. */
  async use(key: string, store: EventStore): Promise<void> {
    if (key === this.key) {
      return this.load();
    }
    this.key = key;
    this.store = store;
    this.items = new Map();
    this.loading = undefined;
    this.publish({ status: "loading" });
    return this.load();
  }

  /** Erase the loaded log on this device. */
  async clear(): Promise<void> {
    await this.load();
    this.items = new Map();
    this.publish();
    await this.store.clear().catch((error: unknown) => {
      console.warn("could not clear the event log", error);
    });
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snap;

  load(): Promise<void> {
    const key = this.key;
    this.loading ??= (async () => {
      const scheduler = await getScheduler();
      let persistent = true;
      let stored: Array<StoredEvent> = [];
      try {
        stored = await this.store.all();
      } catch (error) {
        console.warn("IndexedDB unavailable, progress kept in memory only", error);
        if (key === this.key) {
          this.store = memoryEventStore();
        }
        persistent = false;
      }
      if (key !== this.key) {
        return; // switched to another log meanwhile; that load publishes
      }
      for (const s of stored) {
        if (!this.items.has(s.e.id)) {
          this.items.set(s.e.id, s);
        }
      }
      this.publish({ status: "ready", persistent, scheduler });
    })();
    return this.loading;
  }

  /** Append one answer locally. The UI updates at once; the IndexedDB write follows. */
  async record(e: ReviewEvent): Promise<void> {
    const item = { e, synced: false };
    this.items.set(e.id, item);
    this.publish();
    await this.persist([item]);
  }

  unsyncedEvents(): Array<ReviewEvent> {
    const out: Array<ReviewEvent> = [];
    for (const i of this.items.values()) {
      if (!i.synced) {
        out.push(i.e);
      }
    }
    return sortEvents(out);
  }

  async markSynced(ids: Iterable<string>): Promise<void> {
    const changed: Array<StoredEvent> = [];
    for (const id of ids) {
      const item = this.items.get(id);
      if (item && !item.synced) {
        item.synced = true;
        changed.push(item);
      }
    }
    if (changed.length) {
      this.publish();
      await this.persist(changed);
    }
  }

  /** Merge events pulled from the server: union by id, then replay. */
  async mergeRemote(events: ReadonlyArray<ReviewEvent>): Promise<void> {
    const changed: Array<StoredEvent> = [];
    for (const e of events) {
      const have = this.items.get(e.id);
      if (!have) {
        const item = { e, synced: true };
        this.items.set(e.id, item);
        changed.push(item);
      } else if (!have.synced) {
        have.synced = true;
        changed.push(have);
      }
    }
    if (changed.length) {
      this.publish();
      await this.persist(changed);
    }
  }

  /** Push the whole log again (added to an account, or after the server copy was deleted). */
  async markAllUnsynced(): Promise<void> {
    await this.load();
    const changed = [...this.items.values()].filter((i) => i.synced);
    for (const i of changed) {
      i.synced = false;
    }
    this.publish();
    await this.persist(changed);
  }

  getMeta(key: string): Promise<string | undefined> {
    return this.store.getMeta(key).catch(() => undefined);
  }
  setMeta(key: string, value: string | undefined) {
    return this.store.setMeta(key, value).catch(() => undefined);
  }

  private async persist(items: ReadonlyArray<StoredEvent>) {
    try {
      await this.store.put(items);
    } catch (error) {
      console.warn("could not persist review events", error);
    }
  }

  private publish(patch: Partial<ProgressSnapshot> = {}) {
    const next = { ...this.snap, ...patch };
    const events = sortEvents([...this.items.values()].map((i) => i.e));
    const unsynced = [...this.items.values()].filter((i) => !i.synced).length;
    this.snap = {
      ...next,
      events,
      unsynced,
      progress: next.scheduler ? replay(next.scheduler, events) : next.progress,
    };
    for (const fn of this.listeners) {
      fn();
    }
  }
}
