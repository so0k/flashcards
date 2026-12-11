import { describe, expect, it } from "vite-plus/test";
import { decks, findDeck } from "./decks.ts";

describe("deck bundle", () => {
  it("includes the fixture deck outside production builds", () => {
    const sample = findDeck("sample");
    expect(sample, "decks/_sample should be in the dev/test bundle").toBeDefined();
    expect(sample?.fixture).toBe(true);
    expect(sample?.courseList.map((c) => c.id)).toEqual(sample?.courses);
    expect(decks.every((d) => d.cards.length > 0 || d.courses.length > 0)).toBe(true);
  });
});
