# User stories covered by e2e

Every Playwright test in `e2e/` and the story it checks. Run them with `pnpm e2e`. Devices:
desktop = Desktop Chrome, pixel-7 = Pixel 7, iphone-15 = iPhone 15 viewport on chromium. The
`cross-device` project runs `sync.spec.ts` once; each of its tests opens a "phone" (Pixel 7) and a
"laptop" (Desktop Chrome) browser context itself.

| id  | story                                                                                                                         | spec file: test name                                                                                         | devices                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------- |
| H1  | A visitor opens the site and sees the deck list.                                                                              | `smoke.spec.ts`: home loads and lists the decks                                                              | desktop, pixel-7, iphone-15 |
| H2  | A visitor on an unknown path gets the SPA not-found page.                                                                     | `smoke.spec.ts`: unknown paths render the SPA not-found page                                                 | desktop, pixel-7, iphone-15 |
| H3  | The local sync API answers its health check.                                                                                  | `smoke.spec.ts`: the API is up                                                                               | desktop, pixel-7, iphone-15 |
| L1  | A learner studies a full due session and sees the summary score.                                                              | `study.spec.ts`: study a full due session and see the summary                                                | desktop, pixel-7, iphone-15 |
| L2  | A wrong answer shows why, the explanation and the Skill Builder link, and Again requeues the card.                            | `study.spec.ts`: a wrong answer shows the why, the explanation and the Skill Builder link                    | desktop, pixel-7, iphone-15 |
| L3  | On a phone, a long explanation scrolls from the card to the Skill Builder link, which opens in a new tab.                     | `study.spec.ts`: phones: a long explanation scrolls from the card and the Skill Builder link opens a new tab | pixel-7, iphone-15          |
| L4  | A flip card reveals with Space, rates Good with ArrowRight and Again with a left swipe.                                       | `study.spec.ts`: flip card: Space reveals, ArrowRight rates Good, swipe left rates Again                     | desktop, pixel-7, iphone-15 |
| L5  | Progress (due counts, rehearsal history, mastery lists) survives a reload.                                                    | `study.spec.ts`: progress persists after a reload                                                            | desktop, pixel-7, iphone-15 |
| L6  | With the API down and a stale session, studying still works and answers wait to sync.                                         | `study.spec.ts`: local-only mode works with the API down, even with a stale session                          | desktop, pixel-7, iphone-15 |
| L7  | An exam drill holds explanations until the end, then reviews them with Skill Builder links.                                   | `study.spec.ts`: exam drill holds explanations until the end                                                 | desktop, pixel-7, iphone-15 |
| A1  | A learner signs in with Google, an answer syncs, and signing out (keep on device) keeps the progress.                         | `signin.spec.ts`: sign in with (fake) Google, sync an answer, sign out keeps progress                        | desktop, pixel-7, iphone-15 |
| A2  | The API exchanges a Google ID token for a session, accepts a synced event and refuses the session after sign-out.             | `api.spec.ts`: sign in with a fake Google token, sync, sign out                                              | desktop, pixel-7, iphone-15 |
| S1  | Alice studies 5 cards on her phone, signs in and adds them; her laptop then shows the same progress.                          | `sync.spec.ts`: S1 alice studies on her phone, signs in, and her laptop shows the same progress              | pixel-7 + desktop           |
| S2  | Bob signs in on alice's phone after she signs out: he never sees her progress and her answers never reach his account.        | `sync.spec.ts`: S2 bob signs in on alice's phone after she signs out and never sees her progress             | pixel-7                     |
| S3  | Answers made while the API is unreachable queue up, flush when it is back, and show on the laptop.                            | `sync.spec.ts`: S3 answers made while the API is unreachable sync when it comes back                         | pixel-7 + desktop           |
| S4  | Sign out everywhere on the laptop: the phone's next sync gets 401 `session_revoked` and it signs out, keeping local progress. | `sync.spec.ts`: S4 sign out everywhere on the laptop signs the phone out at its next sync                    | pixel-7 + desktop           |
| S5  | After "Delete my synced data", alice signing in on a new device starts empty.                                                 | `sync.spec.ts`: S5 after deleting her synced data, alice starts empty on a new device                        | pixel-7 + desktop           |

Accounts: the fake picker offers alice and bob (owned by `sync.spec.ts`, erased before each story),
and carol, dave and erin (one per project in `signin.spec.ts`). `api.spec.ts` mints a fresh numeric
`sub` per run. The e2e Worker gets `RATE_LIMIT_SPREAD=5` (dev var, `e2e/stack.mjs`) because the
suite signs in more than 20 times a minute from one address; deployed Workers ignore it.
