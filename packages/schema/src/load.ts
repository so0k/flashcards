// Node-only: reads decks/<deck>/{deck.yaml,courses/*.yaml,cards/*.yaml}, validates them against
// the contract and the cross-references, and builds the bundle the web app ships.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { parse } from "yaml";
import type { z } from "zod";
import { checkChoiceBalance } from "./balance.ts";
import { CardsFileSchema, CourseSchema, DeckSchema } from "./content.ts";
import type { BundledDeck, Card, Course, Deck, DeckBundle } from "./content.ts";

export interface LoadResult {
  /** Every valid deck, fixtures included (filter with `fixture`). */
  decks: Array<BundledDeck>;
  errors: Array<string>;
  warnings: Array<string>;
}

const yamlFiles = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".yaml"))
        .sort()
    : [];

function issuePath(path: ReadonlyArray<PropertyKey>): string {
  return path.map((p) => (typeof p === "number" ? `[${p}]` : `.${String(p)}`)).join("");
}

export function loadDecks(decksDir: string): LoadResult {
  const errors: Array<string> = [];
  const warnings: Array<string> = [];
  const decks: Array<BundledDeck> = [];
  const rel = (f: string) => relative(join(decksDir, ".."), f);

  function read<T>(file: string, schema: z.ZodType<T>): T | undefined {
    let raw: unknown;
    try {
      raw = parse(readFileSync(file, "utf8"), { prettyErrors: true });
    } catch (error) {
      errors.push(
        `${rel(file)}: YAML error: ${error instanceof Error ? error.message : String(error)}`,
      );
      return undefined;
    }
    const r = schema.safeParse(raw);
    if (r.success) {
      return r.data;
    }
    for (const i of r.error.issues) {
      errors.push(`${rel(file)}${issuePath(i.path)}: ${i.message}`);
    }
    return undefined;
  }

  const dirs = existsSync(decksDir)
    ? readdirSync(decksDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
    : [];

  for (const dirName of dirs) {
    const dir = join(decksDir, dirName);
    const fixture = dirName.startsWith("_");
    const deckFile = join(dir, "deck.yaml");
    let deck: Deck | undefined;
    if (existsSync(deckFile)) {
      deck = read(deckFile, DeckSchema);
      const expected = dirName.replace(/^_/, "");
      if (deck && deck.id !== expected) {
        errors.push(`${rel(deckFile)}.id: "${deck.id}" must match its folder ("${expected}")`);
      }
    } else {
      warnings.push(
        `${rel(dir)}: no deck.yaml yet; course and card files are checked but the deck is not bundled`,
      );
    }

    const courses = new Map<string, Course>();
    for (const f of yamlFiles(join(dir, "courses"))) {
      const file = join(dir, "courses", f);
      const course = read(file, CourseSchema);
      if (!course) {
        continue;
      }
      if (course.id !== basename(f, ".yaml")) {
        errors.push(`${rel(file)}.id: "${course.id}" must match the file name`);
      }
      const seen = new Set<string>();
      for (const s of course.sections) {
        if (seen.has(s.id)) {
          errors.push(`${rel(file)}.sections: duplicate section id "${s.id}"`);
        }
        seen.add(s.id);
      }
      courses.set(course.id, course);
    }

    if (deck) {
      for (const c of deck.courses) {
        if (!courses.has(c) && !existsSync(join(dir, "courses", `${c}.yaml`))) {
          errors.push(`${rel(deckFile)}.courses: no courses/${c}.yaml for course "${c}"`);
        }
      }
      for (const c of courses.keys()) {
        if (!deck.courses.includes(c)) {
          errors.push(`${rel(dir)}/courses/${c}.yaml: course is not listed in deck.yaml courses`);
        }
      }
    }

    const cards: Array<Card> = [];
    const cardIds = new Set<string>();
    const cardFiles = new Set<string>();
    for (const f of yamlFiles(join(dir, "cards"))) {
      const file = join(dir, "cards", f);
      const courseId = basename(f, ".yaml");
      cardFiles.add(courseId);
      const course = courses.get(courseId);
      if (!course && !existsSync(join(dir, "courses", f))) {
        errors.push(`${rel(file)}: no courses/${f} for these cards`);
      }
      const list = read(file, CardsFileSchema);
      if (!list) {
        continue;
      }
      list.forEach((card, i) => {
        const at = `${rel(file)}[${i}]`;
        if (cardIds.has(card.id)) {
          errors.push(`${at}.id: duplicate card id "${card.id}"`);
        }
        cardIds.add(card.id);
        if (card.course !== courseId) {
          errors.push(`${at}.course: "${card.course}" must be "${courseId}" (the file name)`);
        }
        if (!card.id.startsWith(`${courseId}-`)) {
          errors.push(`${at}.id: "${card.id}" must start with "${courseId}-"`);
        }
        if (course && !course.sections.some((s) => s.id === card.section)) {
          errors.push(
            `${at}.section: "${card.section}" is not a section id in courses/${courseId}.yaml`,
          );
        }
      });
      errors.push(...checkChoiceBalance(list, rel(file)));
      cards.push(...list);
    }
    for (const c of courses.keys()) {
      if (!cardFiles.has(c)) {
        warnings.push(`${rel(dir)}: course "${c}" has no cards/${c}.yaml yet`);
      }
    }

    if (deck) {
      const courseList = deck.courses.map((c) => courses.get(c)).filter((c): c is Course => !!c);
      const order = new Map(deck.courses.map((c, i) => [c, i]));
      cards.sort((a, b) => (order.get(a.course) ?? 0) - (order.get(b.course) ?? 0));
      decks.push({ ...deck, fixture, courseList, cards });
    }
  }
  return { decks, errors, warnings };
}

export function toBundle(
  decks: Array<BundledDeck>,
  { includeFixtures }: { includeFixtures: boolean },
): DeckBundle {
  return { version: 1, decks: decks.filter((d) => includeFixtures || !d.fixture) };
}
