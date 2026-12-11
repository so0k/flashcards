// Which OIDC issuer the Worker trusts. Production: Google only. The local fake IdP
// (tools/fake-google) is accepted only when ALLOW_FAKE_IDP=1 AND both the request host and the
// issuer host are loopback; a deployed Worker is never reached on a loopback host.
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTPayload } from "jose";
import type { Env } from "../env.ts";

export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export interface IdpConfig {
  issuer: Array<string>;
  jwksUrl: string;
  fake: boolean;
}

export class IdpConfigError extends Error {}

export function idpConfig(
  env: Pick<Env, "OIDC_ISSUER" | "OIDC_JWKS_URL" | "ALLOW_FAKE_IDP">,
  requestUrl: URL,
): IdpConfig {
  if (GOOGLE_ISSUERS.includes(env.OIDC_ISSUER) && env.OIDC_JWKS_URL === GOOGLE_JWKS_URL) {
    return { issuer: GOOGLE_ISSUERS, jwksUrl: GOOGLE_JWKS_URL, fake: false };
  }
  let issuerHost = "";
  let jwksHost = "";
  try {
    issuerHost = new URL(env.OIDC_ISSUER).hostname;
    jwksHost = new URL(env.OIDC_JWKS_URL).hostname;
  } catch {
    // fall through to the refusal below
  }
  if (
    env.ALLOW_FAKE_IDP === "1" &&
    LOOPBACK.has(requestUrl.hostname) &&
    LOOPBACK.has(issuerHost) &&
    LOOPBACK.has(jwksHost)
  ) {
    return { issuer: [env.OIDC_ISSUER], jwksUrl: env.OIDC_JWKS_URL, fake: true };
  }
  throw new IdpConfigError("refusing non-Google issuer outside local dev");
}

let jwks: { url: string; set: ReturnType<typeof createRemoteJWKSet> } | undefined;
function keySet(url: string) {
  if (!jwks || jwks.url !== url) {
    jwks = { url, set: createRemoteJWKSet(new URL(url)) };
  }
  return jwks.set;
}

/** Verifies a GIS ID token (RS256, issuer, audience, expiry). Returns the claims; use only `sub`. */
export async function verifyIdToken(
  credential: string,
  cfg: IdpConfig,
  clientId: string,
): Promise<JWTPayload & { sub: string }> {
  const { payload } = await jwtVerify(credential, keySet(cfg.jwksUrl), {
    issuer: cfg.issuer,
    audience: clientId,
    algorithms: ["RS256"],
    clockTolerance: "5s",
  });
  const { sub } = payload;
  if (!sub) {
    throw new Error("ID token has no sub");
  }
  return { ...payload, sub };
}
