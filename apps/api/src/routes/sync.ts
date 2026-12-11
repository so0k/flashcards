import { SyncRequest } from "@flashcards/schema";
import type { Env } from "../env.ts";
import { fail, json, readJson } from "../http.ts";
import type { Cors } from "../http.ts";
import { authenticate, revoked } from "./authed.ts";

export const MAX_SYNC_BODY = 256 * 1024;

/** POST /sync SyncRequest -> SyncResponse. */
export async function sync(req: Request, env: Env, cors: Cors): Promise<Response> {
  const auth = await authenticate(req, env, cors);
  if (!auth.ok) {
    return auth.response;
  }
  const body = await readJson(req, MAX_SYNC_BODY, cors);
  if (!body.ok) {
    return body.response;
  }
  const parsed = SyncRequest.safeParse(body.value);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const detail = first ? `${first.path.join(".")}: ${first.message}` : undefined;
    return fail(400, "invalid_request", cors, detail);
  }
  const { events, cursor } = parsed.data;
  if (cursor !== undefined && cursor !== "" && !/^\d{1,15}$/.test(cursor)) {
    return fail(400, "invalid_request", cors, "cursor: not one this server issued");
  }
  const r = await env.PLAYER.getByName(auth.session.sub).sync(
    auth.session.sid,
    events,
    Number(cursor || "0"),
  );
  if (!r.ok) {
    return r.reason === "quota" ? fail(413, "quota_exceeded", cors) : revoked(cors);
  }
  return json(r.value, 200, cors);
}
