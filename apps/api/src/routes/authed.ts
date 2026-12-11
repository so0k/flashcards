// Shared front half of every Bearer route: token, signature/expiry, then the per-player rate limit.
// The player's Durable Object makes the last check (sid active) inside each RPC.
import { bearer, verifySession } from "../auth/session.ts";
import type { Session } from "../auth/session.ts";
import type { Env } from "../env.ts";
import { fail } from "../http.ts";
import { limitKey } from "../limits.ts";
import type { Cors } from "../http.ts";

export async function authenticate(
  req: Request,
  env: Env,
  cors: Cors,
): Promise<{ ok: true; session: Session } | { ok: false; response: Response }> {
  const token = bearer(req);
  if (!token) {
    return { ok: false, response: fail(401, "unauthorized", cors, "missing bearer token") };
  }
  const session = await verifySession(env, token);
  if (!session) {
    return { ok: false, response: fail(401, "invalid_token", cors) };
  }
  const { success } = await env.PLAYER_LIMIT.limit({
    key: limitKey(env, new URL(req.url), `p:${session.sub}`),
  });
  if (!success) {
    return { ok: false, response: fail(429, "rate_limited", cors) };
  }
  return { ok: true, session };
}

export const revoked = (cors: Cors) => fail(401, "session_revoked", cors);
