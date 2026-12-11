import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { loadDecks, toBundle } from "../src/load.ts";

const sample = resolve(import.meta.dirname, "../../../decks/_sample");
const tmp: Array<string> = [];
afterEach(() => tmp.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function fixture(edit?: (dir: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "decks-"));
  tmp.push(root);
  cpSync(sample, join(root, "_sample"), { recursive: true });
  edit?.(join(root, "_sample"));
  return loadDecks(root);
}

describe("loadDecks", () => {
  it("loads the sample deck cleanly and keeps fixtures out of the production bundle", () => {
    const r = fixture();
    expect(r.errors).toEqual([]);
    expect(r.decks.map((d) => [d.id, d.fixture, d.cards.length])).toEqual([["sample", true, 4]]);
    expect(toBundle(r.decks, { includeFixtures: false }).decks).toEqual([]);
    expect(toBundle(r.decks, { includeFixtures: true }).decks).toHaveLength(1);
  });

  it("reports unknown sections, duplicate ids and wrong prefixes", () => {
    const r = fixture((dir) =>
      writeFileSync(
        join(dir, "cards/basics.yaml"),
        `- { id: basics-a, course: basics, section: nope, concept: k, type: flip, difficulty: 1, prompt: Q, answer: A, explain: E }
- { id: basics-a, course: basics, section: review, concept: k, type: flip, difficulty: 1, prompt: Q, answer: A, explain: E }
- { id: other-b, course: basics, section: review, concept: k, type: flip, difficulty: 1, prompt: Q, answer: A, explain: E }
`,
      ),
    );
    expect(r.errors.join("\n")).toMatch(/\[0\]\.section: "nope"/);
    expect(r.errors.join("\n")).toMatch(/\[1\]\.id: duplicate card id "basics-a"/);
    expect(r.errors.join("\n")).toMatch(/\[2\]\.id: "other-b" must start with "basics-"/);
  });

  it("reports deck/course mismatches", () => {
    const r = fixture((dir) => {
      writeFileSync(
        join(dir, "courses/extra.yaml"),
        "id: extra\ntitle: X\nurl: https://example.com\nsections: [{ id: a, title: A }]\n",
      );
      writeFileSync(join(dir, "cards/ghost.yaml"), "[]\n");
    });
    expect(r.errors.join("\n")).toMatch(/courses\/extra\.yaml: course is not listed/);
    expect(r.errors.join("\n")).toMatch(/cards\/ghost\.yaml: no courses\/ghost\.yaml/);
  });

  it("warns, but does not fail, for a deck folder without deck.yaml", () => {
    const r = fixture((dir) => rmSync(join(dir, "deck.yaml")));
    expect(r.errors).toEqual([]);
    expect(r.warnings.join("\n")).toMatch(/no deck\.yaml yet/);
    expect(r.decks).toEqual([]);
  });
});
