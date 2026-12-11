// App-wide singletons and their React hooks.
import { useSyncExternalStore } from "react";
import { createApi } from "./api.ts";
import { config } from "./config.ts";
import { ProgressStore } from "./progress.ts";
import { readSession, subscribeSession } from "./session.ts";
import { idbEventStore } from "./store.ts";
import { createSyncController } from "./sync.ts";

export const progressStore = new ProgressStore(idbEventStore());
export const api = createApi(config.apiUrl);
export const syncController = createSyncController(api, progressStore);

export const useProgress = () =>
  useSyncExternalStore(progressStore.subscribe, progressStore.getSnapshot);

export const useSyncStatus = () =>
  useSyncExternalStore(syncController.subscribe, syncController.getStatus);

export const useSession = () => useSyncExternalStore(subscribeSession, () => readSession());
