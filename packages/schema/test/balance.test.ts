import { describe, expect, it } from "vite-plus/test";
import { checkChoiceBalance } from "../src/balance.ts";
import type { Card } from "../src/content.ts";

function single(id: string, texts: Array<string>): Card {
  return {
    id,
    course: "c",
    section: "s",
    concept: "k",
    type: "single",
    difficulty: 1,
    prompt: "Q",
    explain: "E",
    choices: texts.map((text, i) => ({ text, correct: i === 0, why: "W" })),
  };
}

const long = "keeps the full scope of the investigation across every connected account";
const similar = [
  "stores findings in the shared investigation timeline for later review",
  "limits every finding to the current account scope during the run",
  "routes each finding through the configured approval step before closing",
];

describe("checkChoiceBalance", () => {
  it("accepts choices of similar length", () => {
    expect(checkChoiceBalance([single("a", [long, ...similar])], "f.yaml")).toEqual([]);
  });

  it("flags a correct choice far longer than every wrong one", () => {
    const r = checkChoiceBalance(
      [single("a", [long, "no scope", "one account", "a timer"])],
      "f.yaml",
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(
      /^f\.yaml\[0\]\.choices: the correct choice has 11 words, the longest wrong one 2/,
    );
  });

  it("ignores a one-word difference on short choices", () => {
    expect(
      checkChoiceBalance([single("a", ["three whole words", "two words", "one"])], "f.yaml"),
    ).toEqual([]);
  });

  it("flags a course where the correct choice is almost always the single longest", () => {
    const cards = Array.from({ length: 6 }, (_, i) =>
      single(`c-${i}`, [
        `${long} and more`,
        long.split(" ").slice(0, 8).join(" "),
        "short one here today",
        "another short choice now",
      ]),
    );
    const r = checkChoiceBalance(cards, "f.yaml");
    expect(r.join("\n")).toMatch(/f\.yaml: the correct choice is the single longest on 6 of 6/);
  });
});
