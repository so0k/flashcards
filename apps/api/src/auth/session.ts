// Worker-minted session token: HS256 JWT {sub, sid, iat, exp} signed with SESSION_SECRET.
// The sid is also stored in the player's Durable Object, which decides whether it is still active.
import { jwtVerify, SignJWT } from "jose";
import type { Env } from "../env.ts";

export const SESSION_TTL_S = 7 * 24 * 60 * 60;
const ISSUER = "flashcards-api";
const AUDIENCE = "flashcards-session";
const MIN_SECRET_LENGTH = 32;

export class SessionConfigError extends Error {}

export interface Session {
  sub: string;
  sid: string;
  /** Expiry, epoch milliseconds. */
  expiresAt: number;
}

function secret(env: Pick<Env, "SESSION_SECRET">): Uint8Array {
  const s = env.SESSION_SECRET;
  if (!s || s.length < MIN_SECRET_LENGTH) {
    throw new SessionConfigError(`SESSION_SECRET must be set (>= ${MIN_SECRET_LENGTH} chars)`);
  }
  return new TextEncoder().encode(s);
}

export async function mintSession(
  env: Pick<Env, "SESSION_SECRET">,
  sub: string,
): Promise<{ token: string; session: Session }> {
  const key = secret(env);
  const sid = crypto.randomUUID();
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + SESSION_TTL_S;
  const token = await new SignJWT({ sid })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(key);
  return { token, session: { sub, sid, expiresAt: exp * 1000 } };
}

/** Verifies signature, issuer, audience and expiry. Returns undefined for any invalid token. */
export async function verifySession(
  env: Pick<Env, "SESSION_SECRET">,
  token: string,
): Promise<Session | undefined> {
  const key = secret(env);
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
      clockTolerance: "5s",
    });
    const { sub, sid, exp } = payload;
    if (typeof sub !== "string" || !sub || typeof sid !== "string" || !sid || !exp) {
      return undefined;
    }
    return { sub, sid, expiresAt: exp * 1000 };
  } catch {
    return undefined;
  }
}

export function bearer(req: Request): string | undefined {
  const h = req.headers.get("Authorization");
  const m = h?.match(/^Bearer ([A-Za-z0-9._~+/=-]+)$/);
  return m?.[1];
}
