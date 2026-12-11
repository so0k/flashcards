// Rate-limit keys. Local e2e only: `wrangler dev --var RATE_LIMIT_SPREAD:N` (with ALLOW_FAKE_IDP=1,
// on loopback) spreads each key over N buckets, multiplying the limits by N for the test suite,
// which signs in from one address many times. Deployed Workers always use the plain key.
import type { Env } from "./env.ts";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
let turn = 0;

export function limitKey(
  env: Pick<Env, "ALLOW_FAKE_IDP" | "RATE_LIMIT_SPREAD">,
  requestUrl: URL,
  key: string,
): string {
  const spread = Number(env.RATE_LIMIT_SPREAD ?? "1");
  if (
    env.ALLOW_FAKE_IDP !== "1" ||
    !LOOPBACK.has(requestUrl.hostname) ||
    !Number.isInteger(spread) ||
    spread <= 1
  ) {
    return key;
  }
  turn = (turn + 1) % spread;
  return `${key}#${turn}`;
}
