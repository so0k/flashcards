// Sync controller: pushes/pulls when signed in, on change, focus, reconnect and on an interval.
// Privacy on shared devices: the signed-out ("device") log is pushed only to the account it was
// last synced to (`owner`) or that was explicitly allowed to take it in; any other account gets a
// separate log keyed by its `sub` (see activeLog in session.ts).
import type { SessionResponse } from "@flashcards/schema";
import { ApiError, NetworkError, syncOnce } from "./api.ts";
import type { Api } from "./api.ts";
import type { ProgressStore } from "./progress.ts";
import {
  activeLog,
  clearSession,
  readAccount,
  readDevice,
  readSession,
  subscribeSession,
  writeAccount,
  writeDevice,
  writeSession,
} from "./session.ts";
import type { EventStore } from "./store.ts";

export type SyncState = "local" | "idle" | "syncing" | "offline" | "error";
export interface SyncStatus {
  state: SyncState;
  signedIn: boolean;
  lastSyncedAt: Date | undefined;
  pending: number;
  message: string | undefined;
  /** Signed in, waiting for "Add this device's progress to your account?". */
  askMerge: boolean;
}

export function syncLabel(s: SyncStatus): string {
  switch (s.state) {
    case "local":
      return "On this device";
    case "syncing":
      return "Syncing";
    case "offline":
      return s.pending ? `Offline, ${s.pending} to sync` : "Offline";
    case "error":
      return "Sync failed";
    case "idle":
      return s.pending ? `${s.pending} to sync` : "Synced";
  }
}

const CURSOR_KEY = "sync.cursor";
const INTERVAL_MS = 60_000;
const DEBOUNCE_MS = 1500;

/** Where event logs live: the device log, and one per account that does not own the device log. */
export interface LogStores {
  device(): EventStore;
  account(sub: string): EventStore;
}

export function createSyncController(api: Api, progress: ProgressStore, logs: LogStores) {
  const listeners = new Set<() => void>();
  let status: SyncStatus = {
    state: readSession() ? "idle" : "local",
    signedIn: readSession() !== null,
    lastSyncedAt: undefined,
    pending: 0,
    message: undefined,
    askMerge: false,
  };
  let running: Promise<void> | undefined;
  let again = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  /** A sign-in that waits for the merge answer; it is not stored until then. */
  let pending: { session: SessionResponse; sub: string } | undefined;

  const set = (patch: Partial<SyncStatus>) => {
    status = { ...status, ...patch, pending: progress.getSnapshot().unsynced };
    for (const fn of listeners) {
      fn();
    }
  };

  /** Load the log that belongs to `sub` (undefined = signed out). */
  function loadLog(sub: string | undefined) {
    const account = activeLog(sub);
    return account === undefined
      ? progress.use("device", logs.device())
      : progress.use(account, logs.account(account));
  }

  /** Signed out (or session ended): show the device log again. */
  async function toLocal(message?: string) {
    pending = undefined;
    clearSession();
    await loadLog(undefined);
    set({ state: "local", signedIn: false, lastSyncedAt: undefined, message, askMerge: false });
  }

  /** Decide which log a fresh session uses; ask first if local-only progress would be pushed. */
  async function adopt(session: SessionResponse, sub: string) {
    const device = readDevice();
    if (device.owner === undefined && !device.declined.includes(sub)) {
      await progress.use("device", logs.device());
      if (progress.getSnapshot().events.length > 0) {
        pending = { session, sub };
        clearSession();
        set({ state: "local", signedIn: false, askMerge: true, message: undefined });
        return;
      }
      writeDevice({ ...device, owner: sub });
      await logs.device().setMeta(CURSOR_KEY, undefined);
    }
    await commit(session, sub);
  }

  async function commit(session: SessionResponse, sub: string) {
    pending = undefined;
    await loadLog(sub);
    writeAccount(session, sub);
    set({ askMerge: false, message: undefined });
    writeSession(session); // triggers a sync through subscribeSession
  }

  async function run() {
    const session = readSession();
    if (!session) {
      if (!pending) {
        await loadLog(undefined);
        set({ state: "local", signedIn: false });
      }
      return;
    }
    if (globalThis.navigator?.onLine === false) {
      set({ state: "offline", signedIn: true, message: undefined });
      return;
    }
    set({ state: "syncing", signedIn: true, message: undefined });
    try {
      let sub = readAccount(session);
      if (sub === undefined) {
        // A session stored before this device learned whose it is: find out, then decide.
        sub = (await api.sessionInfo(session.token)).sub;
        await adopt(session, sub);
        return;
      }
      await loadLog(sub);
      const cursor = await progress.getMeta(CURSOR_KEY);
      const res = await syncOnce(api, session.token, progress, cursor);
      await progress.setMeta(CURSOR_KEY, res.cursor);
      set({ state: "idle", lastSyncedAt: new Date() });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await toLocal("Your session ended. Sign in again to sync.");
      } else if (error instanceof ApiError && error.status === 429) {
        set({ state: "error", message: "The sync server is busy. Will retry shortly." });
      } else if (error instanceof NetworkError) {
        set({
          state: "offline",
          message: "Sync server unreachable. Progress is saved on this device.",
        });
      } else {
        console.warn("sync failed", error);
        set({ state: "error", message: "Sync failed. Progress is saved on this device." });
      }
    }
  }

  /** Run a sync now, or once more after the current one finishes. */
  function syncNow(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await run();
      } while (again);
    })().finally(() => {
      running = undefined;
    });
    return running;
  }

  /** Sign out locally: keep the account's log on this device, or erase it. */
  async function leave(keep: boolean) {
    const session = readSession();
    const sub = readAccount(session);
    if (!keep) {
      await progress.clear();
      await progress.setMeta(CURSOR_KEY, undefined);
      if (activeLog(sub) === undefined) {
        writeDevice({ ...readDevice(), owner: undefined });
      }
    }
    await toLocal();
    return session;
  }

  const onOnline = () => void syncNow();
  const onOffline = () => readSession() && set({ state: "offline" });

  function schedule() {
    clearTimeout(debounce);
    debounce = setTimeout(() => void syncNow(), DEBOUNCE_MS);
  }

  return {
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getStatus: () => status,
    syncNow,

    /** Wire the triggers and load the right log. Returns a cleanup function. */
    start() {
      let lastUnsynced = progress.getSnapshot().unsynced;
      const offProgress = progress.subscribe(() => {
        const n = progress.getSnapshot().unsynced;
        if (n !== status.pending) {
          set({});
        }
        if (n > lastUnsynced && readSession()) {
          schedule();
        }
        lastUnsynced = n;
      });
      const offSession = subscribeSession(() => {
        set({ signedIn: readSession() !== null });
        void syncNow();
      });
      const onVisible = () => {
        if (document.visibilityState === "visible") {
          void syncNow();
        }
      };
      document.addEventListener("visibilitychange", onVisible);
      addEventListener("online", onOnline);
      addEventListener("offline", onOffline);
      const timer = setInterval(() => readSession() && void syncNow(), INTERVAL_MS);
      void syncNow();
      return () => {
        offProgress();
        offSession();
        document.removeEventListener("visibilitychange", onVisible);
        removeEventListener("online", onOnline);
        removeEventListener("offline", onOffline);
        clearInterval(timer);
        clearTimeout(debounce);
      };
    },

    /** Exchange a Google ID token for a session, learn whose it is, then pick the log. */
    async signIn(credential: string) {
      const session = await api.authGoogle(credential);
      const { sub } = await api.sessionInfo(session.token);
      await adopt(session, sub);
    },

    /** Answer "Add this device's progress to your account?". */
    async answerMerge(add: boolean) {
      if (!pending) {
        return;
      }
      const { session, sub } = pending;
      const device = readDevice();
      if (add) {
        writeDevice({ ...device, owner: sub });
        await progress.use("device", logs.device());
        await progress.markAllUnsynced();
        await progress.setMeta(CURSOR_KEY, undefined);
      } else {
        writeDevice({ ...device, declined: [...new Set([...device.declined, sub])] });
      }
      await commit(session, sub);
    },

    /** Sign out on this device and revoke the session server-side. */
    async signOut({ keep }: { keep: boolean }) {
      const session = await leave(keep);
      if (session) {
        await api.signOut(session.token).catch((error: unknown) => {
          console.warn("could not revoke the session", error);
        });
      }
    },

    /** Revoke every session of this player (all devices). Throws if the server is unreachable. */
    async signOutEverywhere({ keep }: { keep: boolean }) {
      const session = readSession();
      if (session) {
        await api.signOutAll(session.token);
      }
      await leave(keep);
    },

    /**
     * Erase the server copy (events and sessions) and sign out. The device log becomes local-only
     * progress again (asked about at the next sign-in); a separate account log is erased.
     */
    async deleteSyncedData() {
      const session = readSession();
      if (session) {
        await api.deleteMe(session.token);
      }
      const sub = readAccount(session);
      if (activeLog(sub) === undefined) {
        const device = readDevice();
        writeDevice({
          owner: undefined,
          declined: device.declined.filter((d) => d !== sub),
        });
        await progress.markAllUnsynced();
        await progress.setMeta(CURSOR_KEY, undefined);
      } else {
        await progress.clear();
        await progress.setMeta(CURSOR_KEY, undefined);
      }
      await toLocal();
    },
  };
}

export type SyncController = ReturnType<typeof createSyncController>;
