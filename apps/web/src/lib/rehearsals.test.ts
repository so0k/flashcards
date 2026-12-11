import { describe, expect, it } from "vite-plus/test";
import { rehearsals } from "./rehearsals.ts";
import { ev } from "./testing.ts";

describe("rehearsals", () => {
  it("splits on gaps and per deck, newest first", () => {
    const r = rehearsals([
      ev({ cardId: "a", answeredAt: "2026-01-01T10:00:00Z" }),
      ev({ cardId: "b", answeredAt: "2026-01-01T10:05:00Z", correct: false }),
      ev({ cardId: "a", answeredAt: "2026-01-01T10:10:00Z" }),
      ev({ cardId: "a", answeredAt: "2026-01-01T12:00:00Z" }),
      ev({ deck: "other", cardId: "a", answeredAt: "2026-01-01T10:06:00Z" }),
    ]);
    expect(r.map((x) => [x.deck, x.answers, x.correct, x.cards])).toEqual([
      ["t", 1, 1, 1],
      ["other", 1, 1, 1],
      ["t", 3, 2, 2],
    ]);
  });
});
