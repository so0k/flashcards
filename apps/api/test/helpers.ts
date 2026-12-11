// Test fixtures: a local "Google" signing key served at the Google JWKS URL through a fetch spy,
// ID-token and event builders, and a signed-in client. No network.
import { SELF } from "cloudflare:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import type { CryptoKey, JWTPayload } from "jose";
import type { ReviewEvent, SessionResponse } from "@flashcards/schema";
import { vi } from "vite-plus/test";
import { GOOGLE_JWKS_URL } from "../src/auth/idp.ts";

export const SPA = "https://so0k.github.io";
export const API = "https://api.test";
export const CLIENT_ID = "917856139103-76e15fs53nlnj03kqvl9nv9c4147188f.apps.googleusercontent.com";
export const KID = "test-key-1";

const google = await generateKeyPair("RS256", { extractable: true });
/** A second key, published nowhere: tokens signed with it must fail verification. */
export const rogueKey = (await generateKeyPair("RS256")).privateKey;
const jwk = { ...(await exportJWK(google.publicKey)), kid: KID, alg: "RS256", use: "sig" };

const realFetch = globalThis.fetch;
vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
  const url = typeof input === "string" ? input : "url" in input ? input.url : input.href;
  if (url === GOOGLE_JWKS_URL) {
    return Response.json({ keys: [jwk] });
  }
  return realFetch(input, init);
});

let n = 0;
/** A fresh numeric sub per call, so tests never share a Durable Object. */
export const newSub = () => `1${Date.now()}${String(++n).padStart(4, "0")}`;
let ip = 0;
export const newIp = () => `203.0.113.${++ip % 250}`;

export async function idToken(
  claims: JWTPayload & { sub?: string },
  opts: { key?: CryptoKey; kid?: string; expSeconds?: number } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    email: "never-stored@example.com",
    iat: now,
    exp: now + (opts.expSeconds ?? 3600),
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: opts.kid ?? KID })
    .sign(opts.key ?? google.privateKey);
}

export function call(
  path: string,
  init: {
    method?: string;
    token?: string;
    body?: unknown;
    raw?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const headers = new Headers({ Origin: SPA, "CF-Connecting-IP": newIp(), ...init.headers });
  if (init.token) {
    headers.set("Authorization", `Bearer ${init.token}`);
  }
  let body: string | undefined = init.raw;
  if (init.body !== undefined) {
    body = JSON.stringify(init.body);
    headers.set("Content-Type", "application/json");
  }
  return SELF.fetch(`${API}${path}`, { method: init.method ?? "GET", headers, body });
}

export async function signIn(sub: string): Promise<SessionResponse> {
  const r = await call("/auth/google", {
    method: "POST",
    body: { credential: await idToken({ sub }) },
  });
  if (r.status !== 200) {
    throw new Error(`sign-in failed: ${r.status} ${await r.text()}`);
  }
  return r.json();
}

export function event(over: Partial<ReviewEvent> = {}): ReviewEvent {
  return {
    id: crypto.randomUUID(),
    deck: "_sample",
    cardId: "c1",
    rating: 3,
    correct: true,
    answeredAt: new Date().toISOString(),
    durationMs: 1200,
    ...over,
  };
}
