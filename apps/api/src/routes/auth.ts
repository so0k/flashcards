import { AuthGoogleRequest } from "@flashcards/schema";
import type { SessionInfoResponse, SessionResponse } from "@flashcards/schema";
import { JOSEError } from "jose/errors";
import { idpConfig, IdpConfigError, verifyIdToken } from "../auth/idp.ts";
import { mintSession } from "../auth/session.ts";
import type { Env } from "../env.ts";
import { clientIp, fail, json, noContent, readJson } from "../http.ts";
import type { Cors } from "../http.ts";
import { limitKey } from "../limits.ts";
import { tag } from "../log.ts";
import { authenticate, revoked } from "./authed.ts";

const MAX_AUTH_BODY = 8 * 1024;

/** True for errors that mean "this credential is not valid" (vs. JWKS fetch trouble). */
function credentialRejected(error: unknown): boolean {
  if (error instanceof JOSEError) {
    return (
      error.code.startsWith("ERR_JWT_") ||
      error.code.startsWith("ERR_JWS_") ||
      error.code === "ERR_JWKS_NO_MATCHING_KEY" ||
      error.code === "ERR_JWKS_MULTIPLE_MATCHING_KEYS"
    );
  }
  return error instanceof Error && error.message === "ID token has no sub";
}

/** POST /auth/google { credential } -> SessionResponse. Rate limited by client address. */
export async function authGoogle(req: Request, env: Env, cors: Cors): Promise<Response> {
  const { success } = await env.AUTH_LIMIT.limit({
    key: limitKey(env, new URL(req.url), `ip:${clientIp(req)}`),
  });
  if (!success) {
    return fail(429, "rate_limited", cors);
  }
  const body = await readJson(req, MAX_AUTH_BODY, cors);
  if (!body.ok) {
    return body.response;
  }
  const parsed = AuthGoogleRequest.safeParse(body.value);
  if (!parsed.success) {
    return fail(400, "invalid_request", cors, "expected { credential }");
  }
  let sub: string;
  try {
    const cfg = idpConfig(env, new URL(req.url));
    ({ sub } = await verifyIdToken(parsed.data.credential, cfg, env.GOOGLE_CLIENT_ID));
  } catch (error) {
    if (error instanceof IdpConfigError) {
      console.error("auth: issuer refused by the fake-IdP guard");
      return fail(500, "idp_misconfigured", cors);
    }
    if (credentialRejected(error)) {
      return fail(401, "invalid_credential", cors);
    }
    console.error(
      "auth: ID token verification unavailable",
      error instanceof Error ? error.name : "unknown",
    );
    return fail(503, "idp_unavailable", cors);
  }
  if (sub.length > 255) {
    return fail(401, "invalid_credential", cors);
  }
  const { token, session } = await mintSession(env, sub);
  await env.PLAYER.getByName(sub).createSession(session.sid, session.expiresAt);
  console.log(`auth: signed in player=${await tag(sub)}`);
  const res: SessionResponse = { token, expiresAt: new Date(session.expiresAt).toISOString() };
  return json(res, 200, cors);
}

/** GET /auth/session -> SessionInfoResponse when the session is still active. */
export async function sessionInfo(req: Request, env: Env, cors: Cors): Promise<Response> {
  const auth = await authenticate(req, env, cors);
  if (!auth.ok) {
    return auth.response;
  }
  const { sub, sid, expiresAt } = auth.session;
  if (!(await env.PLAYER.getByName(sub).checkSession(sid))) {
    return revoked(cors);
  }
  const res: SessionInfoResponse = { sub, expiresAt: new Date(expiresAt).toISOString() };
  return json(res, 200, cors);
}

/** POST /auth/signout (or DELETE /auth/session): revoke this session. */
export async function signout(req: Request, env: Env, cors: Cors): Promise<Response> {
  const auth = await authenticate(req, env, cors);
  if (!auth.ok) {
    return auth.response;
  }
  const r = await env.PLAYER.getByName(auth.session.sub).revokeSession(auth.session.sid);
  return r.ok ? noContent(cors) : revoked(cors);
}

/** POST /auth/signout-all: revoke every session of this player. */
export async function signoutAll(req: Request, env: Env, cors: Cors): Promise<Response> {
  const auth = await authenticate(req, env, cors);
  if (!auth.ok) {
    return auth.response;
  }
  const r = await env.PLAYER.getByName(auth.session.sub).revokeAllSessions(auth.session.sid);
  return r.ok ? noContent(cors) : revoked(cors);
}
