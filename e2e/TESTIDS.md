# Test ids (apps/web)

Stable `data-testid` hooks for e2e specs. Prefer `getByRole` where a role and name are clear; use
these for the study flow and state that has no good accessible name. Indices are 0-based and follow
the on-screen order (choices and order steps are shuffled per session).

## Home and deck

| id                    | element                                                                  |
| --------------------- | ------------------------------------------------------------------------ |
| `deck-list`           | the list of deck tiles on home                                           |
| `deck-tile-<deck>`    | a deck tile (link to the deck page)                                      |
| `due-count-<deck>`    | the due-today count on a tile (text is the number; absent while loading) |
| `mode-due`            | deck page: start "Due today"                                             |
| `mode-brush-up`       | deck page: start "Brush up"                                              |
| `mode-exam`           | deck page: start "Exam drill"                                            |
| `course-<course>`     | deck page: a course block                                                |
| `run-course-<course>` | deck page: start "Course run" for that course                            |

Study URLs: `./<deck>/study/due`, `./<deck>/study/brush-up`, `./<deck>/study/exam`,
`./<deck>/study/course?course=<course>`.

## Study session

| id                                                  | element                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `session-position`                                  | "n / total" (total grows by one when an Again card is requeued)                                     |
| `exam-timer`                                        | exam countdown                                                                                      |
| `session-empty`                                     | shown when nothing is due                                                                           |
| `card`                                              | the card; `data-type` = flip/single/multi/order, `data-revealed` = true/false; swipe target         |
| `card-source`                                       | course / section line on every card (links to the course page)                                      |
| `card-prompt`                                       | prompt of single/multi/order cards                                                                  |
| `card-answer`                                       | back face of a flip card                                                                            |
| `choice-N`                                          | choice button N (`role` radio/checkbox, `aria-checked`; after Check `data-correct`)                 |
| `why-N`                                             | the `why` under a chosen wrong choice N                                                             |
| `order-item-N`, `move-up-N`, `move-down-N`          | order card step N and its keyboard/touch fallback buttons                                           |
| `reveal`                                            | "Show answer" (flip cards)                                                                          |
| `check`                                             | "Check" (single/multi/order; "Submit" in exam drill)                                                |
| `result`                                            | "Correct" / "Not quite" after Check; `data-correct` = true/false                                    |
| `result-live`                                       | the aria-live status region with the result text                                                    |
| `correct-order`                                     | the correct order list after a wrong order answer                                                   |
| `explanation`                                       | the card's `explain` text                                                                           |
| `skillbuilder-link`                                 | "Learn this in Skill Builder" (shown on wrong answers and revealed flip cards; also in exam review) |
| `action-bar`                                        | the fixed bottom bar (Show answer / Check / ratings)                                                |
| `rate-again`, `rate-hard`, `rate-good`, `rate-easy` | FSRS rating buttons; the prefilled one has `data-suggested="true"`                                  |
| `session-summary`                                   | end-of-session summary                                                                              |
| `summary-score`                                     | "x of y right (z%)"                                                                                 |
| `brush-up-list`                                     | concepts to brush up, with course-section links                                                     |
| `exam-review`                                       | exam drill: per-question review with explanations                                                   |

Keyboard: Space flips (when focus is not on a control), 1-4 rate, ArrowLeft = Again,
ArrowRight = Good, ArrowUp = Easy, Enter on the focused (prefilled) rating accepts it.
Swipes on `card` after the reveal are horizontal only: right = Good, left = Again (threshold
100 px). Easy has no swipe (button or keyboard only); vertical moves scroll the page
(`touch-action: pan-y`).

## Progress

| id                          | element                              |
| --------------------------- | ------------------------------------ |
| `progress-know-well-<deck>` | concepts known well                  |
| `progress-learning-<deck>`  | concepts still being learned         |
| `progress-brush-up-<deck>`  | concepts to brush up                 |
| `rehearsal-list`            | session history, one `listitem` each |

A card is known well in FSRS Review state with stability >= 7 days and a last rating >= Good; it
needs a brush up after an Again in its last two reviews or when retrievability is below 0.7.
A concept's mastery is the share of its cards known well (`apps/web/src/lib/fsrs.ts`).

## Account and sync

| id                           | element                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| `sync-status`                | header badge; `data-state` = local / syncing / idle / offline / error; text e.g. "Synced", "2 to sync" |
| `sign-in`                    | container of the GIS button (fake IdP: a `button` inside; opens a popup picker)                        |
| `signed-in`                  | "Signed in. ..." line (no email or name is shown)                                                      |
| `sign-out`                   | sign out on this device: opens `sign-out-choice`                                                       |
| `sign-out-all`               | sign out everywhere (POST /auth/signout-all): opens `sign-out-choice`                                  |
| `sign-out-choice`            | "keep this account's progress on this device, or remove it?"                                           |
| `sign-out-keep`              | sign out, keeping the account's progress on this device                                                |
| `sign-out-remove`            | sign out and erase the account's progress from this device                                             |
| `merge-question`             | after sign-in with signed-out progress: "Add this device's progress to your account?"                  |
| `merge-yes`, `merge-no`      | add it to the account / keep it aside on this device and start from the account's progress             |
| `delete-synced-data`         | opens the confirm step for DELETE /me                                                                  |
| `delete-synced-data-confirm` | confirms the deletion (and signs out)                                                                  |

The session lives in `localStorage["flashcards.session"]` (`SessionResponse`), its owner's `sub`
in `flashcards.account`, and which account the signed-out log belongs to in `flashcards.device`
(`{ owner?, declined }`). Review events live in IndexedDB `flashcards-events` (the device log:
signed out, or signed in as its owner) or `flashcards-events:<sub>` (any other account on this
device); sync cursors in `flashcards-meta`. Sign-in is rate limited to 20/min per IP; the e2e
Worker multiplies that by `RATE_LIMIT_SPREAD` (see `docs/user-stories.md`).
