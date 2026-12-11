# Flashcards

Study cloud courses with flashcards and short quizzes on your phone. The first deck covers
**AWS Ops Agent**; more decks will follow.

Live site: https://so0k.github.io/flashcards/

- Works without an account: progress is stored in your browser.
- Optional "Sign in with Google" syncs progress between devices.

## Privacy

Without an account nothing leaves your browser. When you sign in, the sync API stores only your
opaque Google account id (`sub`) and your review events (card id, rating, the choice you picked,
time); no email address or name, no analytics. "Delete synced data" in the account panel on the home
page erases everything the server holds for you, and "Sign out everywhere" ends all sessions.

## About the content

The cards are written in our own words to help you revise, and to make you want to take the full
course. They are not a substitute for it. Each card points to the course section that explains the
topic; take the free courses on [AWS Skill Builder](https://skillbuilder.aws/).

Content is **best-effort and dated**: each deck shows the date it was last checked against its
sources. Services change quickly. If a card is wrong or out of date, please open an issue or a pull
request against `decks/` (see [docs/content-contract.md](docs/content-contract.md) for the format).
This project is not affiliated with or endorsed by Amazon Web Services.

## Development

Requires Node 24 and pnpm 11.

```bash
pnpm install
pnpm dev        # web app on http://localhost:5173/flashcards/
pnpm ready      # format, lint, type check, unit tests, deck validation, build
pnpm e2e        # Playwright against a local stack (fake Google sign-in, local Worker)
```

Layout: `apps/web` (React SPA), `apps/api` (Cloudflare Worker + Durable Object),
`packages/schema` (deck and API schemas, deck validator), `tools/fake-google` (local sign-in stand-in
for tests), `e2e` (Playwright), `decks` (content), `iac` (Google Cloud setup for sign-in).

## Licences

- Code: [Apache-2.0](LICENSE).
- Deck content in `decks/`: [CC BY 4.0](LICENSE-CONTENT).
