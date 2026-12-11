import { describe, expect, it } from "vite-plus/test";
import { CardSchema, ReviewEvent, SyncRequest } from "../src/index.ts";

const base = {
  id: "c-x",
  course: "c",
  section: "s",
  concept: "k",
  difficulty: 1,
  prompt: "Q?",
  explain: "Because.",
};
const wrong = (text: string) => ({ text, correct: false, why: "Not it." });

describe("CardSchema", () => {
  it("accepts each card type", () => {
    expect(CardSchema.safeParse({ ...base, type: "flip", answer: "A" }).success).toBe(true);
    expect(
      CardSchema.safeParse({
        ...base,
        type: "single",
        choices: [{ text: "a", correct: true }, wrong("b"), wrong("c")],
      }).success,
    ).toBe(true);
    expect(
      CardSchema.safeParse({
        ...base,
        type: "multi",
        choices: [{ text: "a", correct: true }, { text: "b", correct: true }, wrong("c")],
      }).success,
    ).toBe(true);
    expect(CardSchema.safeParse({ ...base, type: "order", steps: ["1", "2", "3"] }).success).toBe(
      true,
    );
  });

  it("requires `why` on every incorrect choice", () => {
    const r = CardSchema.safeParse({
      ...base,
      type: "single",
      choices: [{ text: "a", correct: true }, { text: "b", correct: false }, wrong("c")],
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["choices", 1, "why"]);
  });

  it("single needs exactly one correct, multi at least two", () => {
    const two = [{ text: "a", correct: true }, { text: "b", correct: true }, wrong("c")];
    expect(CardSchema.safeParse({ ...base, type: "single", choices: two }).success).toBe(false);
    const one = [{ text: "a", correct: true }, wrong("b"), wrong("c")];
    expect(CardSchema.safeParse({ ...base, type: "multi", choices: one }).success).toBe(false);
  });

  it("rejects fields from another type, unknown fields, long prompts and bad ids", () => {
    expect(CardSchema.safeParse({ ...base, type: "flip", answer: "A", steps: ["x"] }).success).toBe(
      false,
    );
    expect(CardSchema.safeParse({ ...base, type: "flip", answer: "A", extra: 1 }).success).toBe(
      false,
    );
    expect(
      CardSchema.safeParse({ ...base, type: "flip", answer: "A", prompt: "x".repeat(281) }).success,
    ).toBe(false);
    expect(CardSchema.safeParse({ ...base, id: "Bad_Id", type: "flip", answer: "A" }).success).toBe(
      false,
    );
    expect(CardSchema.safeParse({ ...base, type: "order", steps: ["1", "2"] }).success).toBe(false);
  });
});

describe("API types", () => {
  const event = {
    id: "0b9e8c1e-3f5a-4c56-9d7e-2a1b3c4d5e6f",
    deck: "ops-agent",
    cardId: "devops-x",
    rating: 3,
    correct: true,
    answeredAt: "2026-12-11T10:00:00.000Z",
    durationMs: 4200,
  };
  it("validates review events and sync requests", () => {
    expect(ReviewEvent.safeParse(event).success).toBe(true);
    expect(ReviewEvent.safeParse({ ...event, rating: 5 }).success).toBe(false);
    expect(ReviewEvent.safeParse({ ...event, id: "nope" }).success).toBe(false);
    expect(SyncRequest.safeParse({ events: [event] }).success).toBe(true);
  });
});
