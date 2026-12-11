// Ports and values of the local e2e stack, shared by scripts/e2e.mjs (build) and
// playwright.config.ts (servers). Override ports with E2E_IDP_PORT / E2E_API_PORT / E2E_SPA_PORT
// to run several worktrees side by side.
const port = (name, fallback) => Number(process.env[name] ?? fallback);

export const IDP_PORT = port("E2E_IDP_PORT", 9090);
export const API_PORT = port("E2E_API_PORT", 8787);
export const SPA_PORT = port("E2E_SPA_PORT", 5173);

export const IDP_URL = `http://localhost:${IDP_PORT}`;
export const API_URL = `http://localhost:${API_PORT}`;
export const SPA_ORIGIN = `http://localhost:${SPA_PORT}`;
export const SPA_URL = `${SPA_ORIGIN}/flashcards/`;
export const CLIENT_ID = "local-e2e.apps.googleusercontent.com";

/** Fresh Durable Object state per run; scripts/e2e.mjs deletes it first. */
export const PERSIST_DIR = ".e2e-state";

/** Worker vars for `wrangler dev --var K:V`; no dev-only value is committed to wrangler.jsonc. */
export const API_VARS = {
  OIDC_ISSUER: IDP_URL,
  OIDC_JWKS_URL: `${IDP_URL}/oauth2/v3/certs`,
  GOOGLE_CLIENT_ID: CLIENT_ID,
  SPA_ORIGIN,
  ALLOW_FAKE_IDP: "1",
  // The suite signs in more than 20 times a minute from one address: 5x the rate limits here only.
  RATE_LIMIT_SPREAD: "5",
  // Dev-only session signing key. Production uses `wrangler secret put SESSION_SECRET`.
  SESSION_SECRET: "e2e-only-session-secret-not-for-production",
};

/** Overrides apps/web/.env.e2e (process env wins over .env files in Vite). */
export const SPA_BUILD_ENV = {
  VITE_GSI_SRC: `${IDP_URL}/gsi/client`,
  VITE_API_URL: API_URL,
  VITE_GOOGLE_CLIENT_ID: CLIENT_ID,
};
