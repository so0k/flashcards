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
  constructor(store: EventStore) {
    this.store = store;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snap;

  load(): Promise<void> {
    this.loading ??= (async () => {
      const scheduler = await getScheduler();
      let persistent = true;
      let stored: Array<StoredEvent> = [];
      try {
        stored = await this.store.all();
      } catch (error) {
        console.warn("IndexedDB unavailable, progress kept in memory only", error);
        this.store = memoryEventStore();
        persistent = false;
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

  /** After signing in (maybe as another account): push everything again; the server dedupes by id. */
  async markAllUnsynced(): Promise<void> {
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
