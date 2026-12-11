# Flashcards: agent guide

Mobile-first SPA (React + TS, Tailwind v4) on GitHub Pages at https://so0k.github.io/flashcards/,
plus an optional Cloudflare Worker API (`flashcards-api`, one SQLite Durable Object per Google `sub`).
Local-first: progress lives in IndexedDB; sign-in only adds sync.

## Commands (repo root, pnpm 11, Node 24)

| Command                      | What it does                                                                                                                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`               | install (lockfile is shared: add deps with `pnpm --filter <pkg> add <dep>`)                                                                                                                                      |
| `pnpm ready`                 | the gate: `vp check --fix && vp check && pnpm validate && vp run -r test && vp run -r build`. Must pass before every commit.                                                                                     |
| `pnpm validate`              | checks `decks/` against `docs/content-contract.md`, writes `packages/schema/generated/bundle*.json`                                                                                                              |
| `pnpm e2e [playwright args]` | e2e build of the SPA, then Playwright with fake Google + `wrangler dev` + `vp preview` (fresh `.e2e-state` each run)                                                                                             |
| `pnpm e2e:summary`           | after a failed `pnpm e2e`: per failing test the error, `error-context.md` (ARIA snapshot), screenshot, trace, console/page errors and HTTP >= 400 from the trace. Read these files; do not open the HTML report. |
| `pnpm dev`                   | `vp dev` for the web app (uses `apps/web/.env.development` = local stack)                                                                                                                                        |

Gotchas: run tests with `vp run -r test` (root `vp test` lacks the Workers pool). `vp check` reads only
the root `vite.config.ts` lint/fmt blocks (per-package rules go in `lint.overrides`). Import test APIs
from `vite-plus/test`, not `vitest`. `vite-plus` is pinned exactly in `pnpm-workspace.yaml`; bump it
together with the `vite` override. Ports 9090/8787/5173 are strict; override with
`E2E_IDP_PORT`/`E2E_API_PORT`/`E2E_SPA_PORT`.

## Layout and contracts

- `docs/content-contract.md`: the deck/card contract. `packages/schema/src/content.ts` implements it (zod).
- `packages/schema/src/api.ts`: API contract (`API_PATHS`, `ReviewEvent`, `SyncRequest`/`SyncResponse`,
  `AuthGoogleRequest`, `SessionResponse`, `SESSION_STORAGE_KEY`). Web and Worker both validate with it.
- `packages/schema/src/load.ts` (Node only): deck loader + cross-reference checks used by `pnpm validate`.
- `decks/<id>/`: content (CC BY 4.0). `decks/_sample/` is a fixture: folders starting with `_` are
  validated but only shipped in dev/test/e2e builds, never to Pages.
- `apps/web/src/`: `routes.tsx` (router, basename `/flashcards`), `features/<feature>/` (pages and
  feature logic), `lib/` (shared non-UI: `decks.ts` = the validated bundle via `virtual:decks`,
  `config.ts` = build-time env), `components/` (shared UI).
- `apps/api/src/`: `index.ts` (router), `http.ts` (CORS for exactly `SPA_ORIGIN`, json), `auth/idp.ts`
  (issuer guard + ID-token verify), `auth/session.ts` (our HS256 session token), `player/player.ts`
  (the Durable Object: sessions + events), `routes/` (one file per route group). Endpoints, error
  codes and first-deploy steps: `apps/api/README.md`.
- `tools/fake-google/`: local OIDC issuer + GIS stub + account picker (alice, bob, carol, dave,
  erin). Never deployed.
- `e2e/`: Playwright specs; `e2e/stack.mjs` holds ports and dev values. Projects: desktop-chrome,
  pixel-7, iphone-15 (chromium), cross-device (`sync.spec.ts`, phone + laptop contexts). Every
  test is listed in `docs/user-stories.md`; keep it in step.

## Rules

- No emojis anywhere (UI, content, commits). Icons come from `lucide-react`.
- Fake IdP guard: the Worker trusts a non-Google issuer only with `ALLOW_FAKE_IDP=1` on loopback.
  Never put `ALLOW_FAKE_IDP` or localhost values in `apps/api/wrangler.jsonc` or `.env.production`;
  the Pages build fails if `localhost:<port>` or fake-IdP markers reach the bundle.
- Store only the Google `sub` server-side; never emails. Route to `env.PLAYER.getByName(sub)` only
  with a `sub` from a verified token.
- Card ids are permanent (progress is keyed on them). Content rules are in `docs/content-contract.md`.
- E2E assertions carry a message (it becomes the failure title) and use `getByRole`/`getByTestId`.
- Never commit `packages/schema/generated/`, `.e2e-state`, `test-results`, `playwright-report`, or
  `iac/config.local.json`.
