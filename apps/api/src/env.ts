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
      AUTH_LIMIT: RateLimit;
      PLAYER_LIMIT: RateLimit;
      PLAYER: DurableObjectNamespace<Player>;
    }
  }
}

export type Env = Cloudflare.Env;
