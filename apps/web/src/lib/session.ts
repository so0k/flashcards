// The Worker-minted Bearer session, kept in localStorage under SESSION_STORAGE_KEY.
import { SESSION_STORAGE_KEY, SessionResponse } from "@flashcards/schema";

const listeners = new Set<() => void>();
interface Cached {
  raw: string | null;
  value: SessionResponse | null;
}
let cached: Cached = { raw: null, value: null };

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function parseSession(raw: string | null): SessionResponse | null {
  try {
    const parsed = SessionResponse.safeParse(JSON.parse(raw ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The stored session if it parses and has not expired, else null. */
export function readSession(now = Date.now()): SessionResponse | null {
  const raw = storage()?.getItem(SESSION_STORAGE_KEY) ?? null;
  if (raw !== cached.raw) {
    cached = { raw, value: parseSession(raw) };
  }
  return cached.value && Date.parse(cached.value.expiresAt) > now ? cached.value : null;
}

export function writeSession(session: SessionResponse) {
  storage()?.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  notify();
}

export function clearSession() {
  storage()?.removeItem(SESSION_STORAGE_KEY);
  notify();
}

export function subscribeSession(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_STORAGE_KEY) {
      fn();
    }
  };
  globalThis.addEventListener?.("storage", onStorage);
  return () => {
    listeners.delete(fn);
    globalThis.removeEventListener?.("storage", onStorage);
  };
}

function notify() {
  for (const fn of listeners) {
    fn();
  }
}
