import type { Player } from "./player/player.ts";

// Declared on the global Cloudflare.Env so `env` from "cloudflare:workers" / "cloudflare:test"
// is typed too. Keep in step with wrangler.jsonc.
declare global {
  namespace Cloudflare {
    interface Env {
      OIDC_ISSUER: string;
      OIDC_JWKS_URL: string;
      GOOGLE_CLIENT_ID: string;
      SPA_ORIGIN: string;
      /** Local dev/e2e only ("1"), passed with `wrangler dev --var`. Never deployed. */
      ALLOW_FAKE_IDP?: string;
      /** Local e2e only: spread rate-limit keys over N buckets (src/limits.ts). Never deployed. */
      RATE_LIMIT_SPREAD?: string;
      /** HS256 key for session tokens (>= 32 chars). `wrangler secret put SESSION_SECRET`; e2e passes a dev value with --var. */
      SESSION_SECRET?: string;
      AUTH_LIMIT: RateLimit;
      PLAYER_LIMIT: RateLimit;
      PLAYER: DurableObjectNamespace<Player>;
    }
  }
}

export type Env = Cloudflare.Env;
