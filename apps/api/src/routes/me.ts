import type { Env } from "../env.ts";
import { noContent } from "../http.ts";
import type { Cors } from "../http.ts";
import { authenticate, revoked } from "./authed.ts";

/** DELETE /me: erase all of this player's server data (events and sessions). */
export async function deleteMe(req: Request, env: Env, cors: Cors): Promise<Response> {
  const auth = await authenticate(req, env, cors);
  if (!auth.ok) {
    return auth.response;
  }
  const r = await env.PLAYER.getByName(auth.session.sub).deleteEverything(auth.session.sid);
  return r.ok ? noContent(cors) : revoked(cors);
}
