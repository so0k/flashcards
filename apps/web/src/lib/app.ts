// App-wide singletons and their React hooks.
import { useSyncExternalStore } from "react";
import { createApi } from "./api.ts";
import { config } from "./config.ts";
import { ProgressStore } from "./progress.ts";
import { activeLog, readAccount, readSession, subscribeSession } from "./session.ts";
import { idbEventStore } from "./store.ts";
import { createSyncController } from "./sync.ts";

// Open the log of the stored session right away, so another account's progress never flashes.
const initial = activeLog(readAccount());
export const progressStore = new ProgressStore(idbEventStore(initial), initial ?? "device");
export const api = createApi(config.apiUrl);
export const syncController = createSyncController(api, progressStore, {
  device: () => idbEventStore(),
  account: (sub) => idbEventStore(sub),
});

export const useProgress = () =>
  useSyncExternalStore(progressStore.subscribe, progressStore.getSnapshot);

export const useSyncStatus = () =>
  useSyncExternalStore(syncController.subscribe, syncController.getStatus);

export const useSession = () => useSyncExternalStore(subscribeSession, () => readSession());
