// `pnpm validate`: checks every deck against docs/content-contract.md and writes
//   generated/bundle.json           production decks (fixtures in decks/_* excluded)
//   generated/bundle.fixtures.json  all decks, for dev and e2e builds
// Usage: node src/validate.ts [--decks <dir>] [--out <dir>] [--quiet]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadDecks, toBundle } from "./load.ts";

const here = import.meta.dirname;
const { values } = parseArgs({
  options: {
    decks: { type: "string", default: resolve(here, "../../../decks") },
    out: { type: "string", default: resolve(here, "../generated") },
    quiet: { type: "boolean", default: false },
  },
});

const { decks, errors, warnings } = loadDecks(values.decks);
if (!values.quiet) {
  for (const w of warnings) {
    console.warn(`warning: ${w}`);
  }
}
for (const e of errors) {
  console.error(`error: ${e}`);
}
if (errors.length) {
  console.error(`validate: ${errors.length} error(s); no bundle written`);
  process.exit(1);
}

mkdirSync(values.out, { recursive: true });
for (const [file, includeFixtures] of [
  ["bundle.json", false],
  ["bundle.fixtures.json", true],
] as const) {
  writeFileSync(
    join(values.out, file),
    `${JSON.stringify(toBundle(decks, { includeFixtures }))}\n`,
  );
}
if (!values.quiet) {
  const summary = decks
    .map((d) => `${d.id}${d.fixture ? " (fixture)" : ""}: ${d.cards.length} cards`)
    .join(", ");
  console.log(`validate: ok; ${summary || "no decks"}`);
}
