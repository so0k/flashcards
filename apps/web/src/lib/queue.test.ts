import { describe, expect, it } from "vite-plus/test";
import { getScheduler, replay } from "./fsrs.ts";
import { seededRandom } from "./grading.ts";
import {
  brushUpQueue,
  conceptScores,
  courseQueue,
  dueQueue,
  examQueue,
  lessonOrder,
  mastery,
  newIntroducedToday,
  weakestConcepts,
} from "./queue.ts";
import { ev, testDeck } from "./testing.ts";

const deck = testDeck();
const at = (iso: string) => new Date(iso);

describe("lessonOrder", () => {
  it("follows deck course order, then section order, then file order", () => {
    expect(lessonOrder(deck).map((c) => c.id)).toEqual(["b-1", "b-2", "b-3", "a-1", "a-2"]);
  });
});

describe("dueQueue", () => {
  it("introduces new cards in lesson order, capped per day", async () => {
    const s = await getScheduler();
    const empty = replay(s, []);
    expect(dueQueue(deck, empty, at("2026-01-01T12:00:00"))).toEqual([
      "b-1",
      "b-2",
      "b-3",
      "a-1",
      "a-2",
    ]);
    expect(dueQueue(deck, empty, at("2026-01-01T12:00:00"), 2)).toEqual(["b-1", "b-2"]);
  });

  it("puts due reviews first and counts today's new cards against the cap", async () => {
    const s = await getScheduler();
    const progress = replay(s, [
      ev({
        cardId: "b-1",
        answeredAt: at("2026-01-01T09:00:00").toISOString(),
        rating: 1,
        correct: false,
      }),
      ev({ cardId: "a-1", answeredAt: at("2025-12-01T09:00:00").toISOString(), rating: 3 }),
    ]);
    const now = at("2026-01-01T12:00:00");
    expect(newIntroducedToday(deck, progress, now)).toBe(1);
    // a-1 (reviewed a month ago) and b-1 (Again this morning) are due; cap 2 leaves room for 1 new.
    const q = dueQueue(deck, progress, now, 2);
    expect(q.slice(0, 2).sort()).toEqual(["a-1", "b-1"]);
    expect(q.slice(2)).toEqual(["b-2"]);
  });

  it("leaves out reviews that are not due yet", async () => {
    const s = await getScheduler();
    const progress = replay(s, [
      ev({ cardId: "b-1", answeredAt: at("2026-01-01T09:00:00").toISOString(), rating: 4 }),
    ]);
    expect(dueQueue(deck, progress, at("2026-01-01T12:00:00"), 0)).toEqual([]);
  });
});

describe("concepts and brush up", () => {
  it("ranks seen concepts by score before unseen ones", async () => {
    const s = await getScheduler();
    const now = at("2026-01-01T12:00:00");
    const progress = replay(s, [
      ev({ cardId: "b-1", answeredAt: at("2026-01-01T09:00:00").toISOString(), rating: 4 }),
      ev({
        cardId: "a-1",
        answeredAt: at("2026-01-01T09:00:00").toISOString(),
        rating: 1,
        correct: false,
      }),
    ]);
    const scores = conceptScores(s, deck, progress, now);
    expect(scores.map((c) => c.concept)).toEqual(["gamma", "beta", "alpha"]);
    expect(weakestConcepts(scores, 10)).toEqual(["alpha", "gamma", "beta"]);
    expect(weakestConcepts(scores, 1)).toEqual(["alpha"]);
    expect(brushUpQueue(deck, ["alpha"])).toEqual(["a-1", "a-2"]);
    const m = mastery(s, deck, progress, now);
    expect(m).toBeGreaterThan(0);
    expect(m).toBeLessThan(1);
  });
});

describe("courseQueue and examQueue", () => {
  it("runs one course in lesson order", () => {
    expect(courseQueue(deck, "b")).toEqual(["b-1", "b-2", "b-3"]);
  });

  it("drills only gradeable difficulty 2/3 cards, deterministically for a seed", () => {
    const q = examQueue(deck, seededRandom("x"), 10);
    expect([...q].sort()).toEqual(["a-2", "b-2"]);
    expect(examQueue(deck, seededRandom("x"), 10)).toEqual(q);
    expect(examQueue(deck, seededRandom("x"), 1)).toHaveLength(1);
  });
});
