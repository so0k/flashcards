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
  storage()?.removeItem(ACCOUNT_KEY);
  notify();
}

// Which Google `sub` the stored session belongs to (from GET /auth/session), tied to the token.
const ACCOUNT_KEY = "flashcards.account";
const tokenTag = (token: string) => token.slice(-16);

export function writeAccount(session: SessionResponse, sub: string) {
  storage()?.setItem(ACCOUNT_KEY, JSON.stringify({ sub, tag: tokenTag(session.token) }));
}

/** The `sub` of the stored session, if this device has learned it for that token. */
export function readAccount(session: SessionResponse | null = readSession()): string | undefined {
  try {
    const raw: unknown = JSON.parse(storage()?.getItem(ACCOUNT_KEY) ?? "null");
    if (session && raw && typeof raw === "object" && "sub" in raw && "tag" in raw) {
      return raw.tag === tokenTag(session.token) && typeof raw.sub === "string"
        ? raw.sub
        : undefined;
    }
  } catch {
    // unreadable: treat as unknown
  }
  return undefined;
}

/**
 * Device ownership of the signed-out log: `owner` is the `sub` it was last synced to (none =
 * local-only progress), `declined` the accounts that chose not to take it in.
 */
export interface DeviceLog {
  owner?: string;
  declined: Array<string>;
}
const DEVICE_KEY = "flashcards.device";

export function readDevice(): DeviceLog {
  try {
    const raw: unknown = JSON.parse(storage()?.getItem(DEVICE_KEY) ?? "null");
    if (raw && typeof raw === "object") {
      const owner = "owner" in raw && typeof raw.owner === "string" ? raw.owner : undefined;
      const declined =
        "declined" in raw && Array.isArray(raw.declined)
          ? raw.declined.filter((d): d is string => typeof d === "string")
          : [];
      return { owner, declined };
    }
  } catch {
    // unreadable: local-only
  }
  return { declined: [] };
}

export function writeDevice(d: DeviceLog) {
  storage()?.setItem(DEVICE_KEY, JSON.stringify(d));
}

/** The log in use: the device log when signed out or signed in as its owner, else the account's. */
export function activeLog(sub: string | undefined, device: DeviceLog = readDevice()) {
  return sub === undefined || sub === device.owner ? undefined : sub;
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
