import { describe, expect, it } from "vite-plus/test";
import { gradeChoices, gradeOrder, seededRandom, shuffledSteps, suggestRating } from "./grading.ts";
import type { ChoiceCard, OrderCard } from "./grading.ts";

const multi: ChoiceCard = {
  id: "m",
  course: "c",
  section: "s",
  concept: "k",
  type: "multi",
  difficulty: 2,
  prompt: "p",
  explain: "e",
  choices: [
    { text: "A", correct: true },
    { text: "B", correct: true },
    { text: "C", correct: false, why: "no" },
  ],
};
const order: OrderCard = {
  id: "o",
  course: "c",
  section: "s",
  concept: "k",
  type: "order",
  difficulty: 1,
  prompt: "p",
  explain: "e",
  steps: ["one", "two", "three", "four"],
};

describe("grading", () => {
  it("multi needs exactly the correct set", () => {
    expect(gradeChoices(multi, ["B", "A"])).toBe(true);
    expect(gradeChoices(multi, ["A"])).toBe(false);
    expect(gradeChoices(multi, ["A", "B", "C"])).toBe(false);
    expect(gradeChoices(multi, [])).toBe(false);
  });

  it("single is right only with the correct choice", () => {
    const single: ChoiceCard = {
      ...multi,
      type: "single",
      choices: [
        { text: "A", correct: true },
        { text: "C", correct: false, why: "no" },
        { text: "D", correct: false, why: "no" },
      ],
    };
    expect(gradeChoices(single, ["A"])).toBe(true);
    expect(gradeChoices(single, ["C"])).toBe(false);
  });

  it("order must match the steps exactly", () => {
    expect(gradeOrder(order, ["one", "two", "three", "four"])).toBe(true);
    expect(gradeOrder(order, ["two", "one", "three", "four"])).toBe(false);
    expect(gradeOrder(order, ["one", "two", "three"])).toBe(false);
  });

  it("suggests Again for wrong and Good for right", () => {
    expect(suggestRating(false)).toBe(1);
    expect(suggestRating(true)).toBe(3);
  });

  it("shuffles order cards deterministically and never already solved", () => {
    for (let i = 0; i < 50; i++) {
      const a = shuffledSteps(order, seededRandom(`seed-${i}`));
      expect(gradeOrder(order, a)).toBe(false);
      expect([...a].sort()).toEqual([...order.steps].sort());
      expect(shuffledSteps(order, seededRandom(`seed-${i}`))).toEqual(a);
    }
  });
});
