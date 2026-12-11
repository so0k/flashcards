// Typed client for the Worker API (packages/schema/src/api.ts). Responses are validated.
import {
  API_PATHS,
  ErrorResponse,
  MAX_SYNC_EVENTS,
  SessionInfoResponse,
  SessionResponse,
  SyncResponse,
} from "@flashcards/schema";
import type { ReviewEvent, SyncRequest } from "@flashcards/schema";

/** HTTP error from the API; `status` 401 means the session is gone, `code` says why. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
/** The API could not be reached (offline, DNS, CORS, server down). */
export class NetworkError extends Error {}

export interface Api {
  authGoogle(credential: string): Promise<SessionResponse>;
  /** GET /auth/session: whose session this is. */
  sessionInfo(token: string): Promise<SessionInfoResponse>;
  sync(token: string, body: SyncRequest): Promise<SyncResponse>;
  /** POST /auth/signout: revoke this session. */
  signOut(token: string): Promise<void>;
  /** POST /auth/signout-all: revoke every session of this player (all devices). */
  signOutAll(token: string): Promise<void>;
  /** DELETE /me: erase the player's server data (events and sessions). */
  deleteMe(token: string): Promise<void>;
}

function jsonInit(token: string | undefined, body: unknown): RequestInit {
  const headers = new Headers({ "content-type": "application/json" });
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }
  return { method: "POST", headers, body: JSON.stringify(body) };
}

const bearerInit = (method: string, token: string): RequestInit => ({
  method,
  headers: { authorization: `Bearer ${token}` },
});

const noContent = () => undefined;

export function createApi(baseUrl: string, fetchImpl: typeof fetch = (...a) => fetch(...a)): Api {
  async function call<T>(path: string, init: RequestInit, parse: (body: unknown) => T): Promise<T> {
    let res: Response;
    try {
      res = await fetchImpl(new URL(path, baseUrl), init);
    } catch (error) {
      throw new NetworkError(error instanceof Error ? error.message : String(error));
    }
    if (!res.ok) {
      const body = ErrorResponse.safeParse(await res.json().catch(() => undefined));
      throw new ApiError(
        res.status,
        `${init.method ?? "GET"} ${path}: HTTP ${res.status}`,
        body.success ? body.data.error : undefined,
      );
    }
    return parse(res.status === 204 ? undefined : await res.json());
  }
  return {
    authGoogle: (credential) =>
      call(API_PATHS.authGoogle, jsonInit(undefined, { credential }), (b) =>
        SessionResponse.parse(b),
      ),
    sessionInfo: (token) =>
      call(API_PATHS.session, bearerInit("GET", token), (b) => SessionInfoResponse.parse(b)),
    sync: (token, body) =>
      call(API_PATHS.sync, jsonInit(token, body), (b) => SyncResponse.parse(b)),
    signOut: (token) => call(API_PATHS.signout, bearerInit("POST", token), noContent),
    signOutAll: (token) => call(API_PATHS.signoutAll, bearerInit("POST", token), noContent),
    deleteMe: (token) => call(API_PATHS.me, bearerInit("DELETE", token), noContent),
  };
}

export interface SyncLog {
  unsyncedEvents(): Array<ReviewEvent>;
  markSynced(ids: Iterable<string>): Promise<void>;
  mergeRemote(events: ReadonlyArray<ReviewEvent>): Promise<void>;
}

/**
 * One sync round: push unacknowledged events in batches, pull everything after the cursor,
 * repeat while the server says `more` or local events remain. Returns the new cursor.
 */
export async function syncOnce(
  api: Api,
  token: string,
  log: SyncLog,
  cursor: string | undefined,
): Promise<{ cursor: string | undefined; pushed: number; pulled: number }> {
  let pushed = 0;
  let pulled = 0;
  for (let round = 0; round < 1000; round++) {
    const batch = log.unsyncedEvents().slice(0, MAX_SYNC_EVENTS);
    const res = await api.sync(
      token,
      cursor === undefined ? { events: batch } : { events: batch, cursor },
    );
    await log.markSynced(res.accepted);
    await log.mergeRemote(res.events);
    cursor = res.cursor;
    pushed += res.accepted.length;
    pulled += res.events.length;
    const stuck = batch.length > 0 && res.accepted.length === 0;
    if (stuck) {
      throw new ApiError(422, "the server accepted none of the pushed events");
    }
    if (!res.more && log.unsyncedEvents().length === 0) {
      break;
    }
  }
  return { cursor, pushed, pulled };
}
