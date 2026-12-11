// Sync controller: pushes/pulls when signed in, on change, focus, reconnect and on an interval.
import { ApiError, NetworkError, syncOnce } from "./api.ts";
import type { Api } from "./api.ts";
import type { ProgressStore } from "./progress.ts";
import { clearSession, readSession, subscribeSession, writeSession } from "./session.ts";

export type SyncState = "local" | "idle" | "syncing" | "offline" | "error";
export interface SyncStatus {
  state: SyncState;
  signedIn: boolean;
  lastSyncedAt: Date | undefined;
  pending: number;
  message: string | undefined;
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

export function createSyncController(api: Api, progress: ProgressStore) {
  const listeners = new Set<() => void>();
  let status: SyncStatus = {
    state: readSession() ? "idle" : "local",
    signedIn: readSession() !== null,
    lastSyncedAt: undefined,
    pending: 0,
    message: undefined,
  };
  let running: Promise<void> | undefined;
  let again = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;

  const set = (patch: Partial<SyncStatus>) => {
    status = { ...status, ...patch, pending: progress.getSnapshot().unsynced };
    for (const fn of listeners) {
      fn();
    }
  };

  async function run() {
    const session = readSession();
    if (!session) {
      set({ state: "local", signedIn: false });
      return;
    }
    if (globalThis.navigator?.onLine === false) {
      set({ state: "offline", signedIn: true, message: undefined });
      return;
    }
    set({ state: "syncing", signedIn: true, message: undefined });
    try {
      await progress.load();
      const cursor = await progress.getMeta(CURSOR_KEY);
      const res = await syncOnce(api, session.token, progress, cursor);
      await progress.setMeta(CURSOR_KEY, res.cursor);
      set({ state: "idle", lastSyncedAt: new Date() });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSession();
        set({
          state: "local",
          signedIn: false,
          message: "Your session ended. Sign in again to sync.",
        });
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

  async function forget() {
    const session = readSession();
    clearSession();
    await progress.setMeta(CURSOR_KEY, undefined);
    set({ state: "local", signedIn: false, lastSyncedAt: undefined, message: undefined });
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

    /** Wire the triggers. Returns a cleanup function. */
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

    /** Exchange a Google ID token for a session, then push all local events. */
    async signIn(credential: string) {
      const session = await api.authGoogle(credential);
      await progress.load();
      await progress.markAllUnsynced();
      await progress.setMeta(CURSOR_KEY, undefined);
      writeSession(session);
    },

    /** Forget the session on this device (local progress stays) and revoke it server-side. */
    async signOut() {
      const session = await forget();
      if (session) {
        await api.signOut(session.token).catch((error: unknown) => {
          console.warn("could not revoke the session", error);
        });
      }
    },

    /** Revoke every session of this player (all devices). Throws if the server is unreachable. */
    async signOutEverywhere() {
      const session = readSession();
      if (session) {
        await api.signOutAll(session.token);
      }
      await forget();
    },

    /** Erase the server copy (events and sessions) and sign out. Local progress stays. */
    async deleteSyncedData() {
      const session = readSession();
      if (session) {
        await api.deleteMe(session.token);
      }
      await forget();
      await progress.markAllUnsynced();
    },
  };
}

export type SyncController = ReturnType<typeof createSyncController>;
