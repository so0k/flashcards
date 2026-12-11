# flashcards-api

Optional sync API for the Flashcards SPA: a Cloudflare Worker on workers.dev with one SQLite
Durable Object (`Player`) per Google `sub`. Free plan. No emails or names are stored.

## Endpoints

All bodies are JSON and validated with `packages/schema/src/api.ts`. Errors are
`{ "error": "<code>", "detail"?: "..." }` and carry the CORS headers for `SPA_ORIGIN`.

| Method + path            | Auth   | Result                                                                                     |
| ------------------------ | ------ | ------------------------------------------------------------------------------------------ |
| `GET /health`            | none   | `{ ok: true }`                                                                             |
| `POST /auth/google`      | none   | `{ credential }` (GIS ID token) -> `SessionResponse` `{ token, expiresAt }` (7 d)          |
| `GET /auth/session`      | Bearer | `SessionInfoResponse` `{ sub, expiresAt }`                                                 |
| `POST /auth/signout`     | Bearer | 204, revokes this session (`DELETE /auth/session` does the same)                           |
| `POST /auth/signout-all` | Bearer | 204, revokes every session of the player                                                   |
| `POST /sync`             | Bearer | `SyncRequest` `{ events, cursor? }` -> `SyncResponse` `{ accepted, events, cursor, more }` |
| `DELETE /me`             | Bearer | 204, erases all of the player's events and sessions                                        |

Status codes: 400 `invalid_json` / `invalid_request`, 401 `unauthorized` (no Bearer),
`invalid_token` (bad signature or expired), `session_revoked`, `invalid_credential` (Google token
rejected), 403 `forbidden_origin` (an `Origin` other than `SPA_ORIGIN`), 404, 405, 413 `too_large`
(body over 256 KB on `/sync`, 8 KB on `/auth/google`) / `quota_exceeded`, 429 `rate_limited`
(`Retry-After: 60`), 500 `idp_misconfigured` / `session_misconfigured`, 503 `idp_unavailable`.

Sync: events are stored once per id (`INSERT OR IGNORE`, so retries are safe). The response holds
up to 500 events with a server sequence number above `cursor` (from any device, including the ones
just pushed; clients union by id) and the new `cursor`. While `more` is true, call again with it.
Events answered more than 10 minutes in the future are left out of `accepted`.

## Develop and test

```sh
pnpm --filter api test   # Worker + Durable Object in workerd, local test JWKS, no network
pnpm e2e                 # full local stack; SESSION_SECRET comes from e2e/stack.mjs (dev only)
```

`e2e/stack.mjs` also passes `RATE_LIMIT_SPREAD=5`: with `ALLOW_FAKE_IDP=1` on loopback it spreads
each rate-limit key over 5 buckets (`src/limits.ts`), so the suite can sign in more than 20 times a
minute. Deployed Workers ignore it, and `scripts/predeploy-check.mjs` refuses it in `wrangler.jsonc`.

## First deploy

Nothing in git carries the account id or secrets. `wrangler.jsonc` keeps the stand-in
`0123456789abcdef0123456789abcdef`; `scripts/predeploy-check.mjs` refuses unsafe config (fake IdP,
loopback URLs, a committed `SESSION_SECRET`), takes the real id from `CLOUDFLARE_ACCOUNT_ID` and
writes the gitignored `wrangler.deploy.jsonc` that the deploy scripts pass to wrangler (wrangler
would otherwise prefer the stand-in in `wrangler.jsonc` over the variable).

```sh
cd apps/api
pnpm exec wrangler login
pnpm exec wrangler whoami                      # note the account id
export CLOUDFLARE_ACCOUNT_ID=<32-hex account id>
pnpm run deploy                                # predeploy-check + wrangler deploy
pnpm run secret:session                        # wrangler secret put SESSION_SECRET
```

For the secret, paste a random value of at least 32 characters, for example the output of
`openssl rand -base64 48`. Deploying first and setting the secret second is fine: until the secret
exists, sign-in answers 500 `session_misconfigured`; `secret put` rolls out a new version. Rotating
the secret later signs everyone out (their tokens stop verifying), which is the intended kill switch.

Then point the SPA at the Worker: wrangler prints the URL
(`https://flashcards-api.<subdomain>.workers.dev`). Set `VITE_API_URL` in
`apps/web/.env.production` to it if it differs from the committed value, and make sure
`SPA_ORIGIN` in `wrangler.jsonc` is the exact Pages origin (`https://so0k.github.io`). Check with
`curl https://flashcards-api.<subdomain>.workers.dev/health`.
