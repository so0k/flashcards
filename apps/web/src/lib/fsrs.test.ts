import { describe, expect, it } from "vite-plus/test";
import { cardKey, cardScore, getScheduler, mergeEvents, replay } from "./fsrs.ts";
import { ev } from "./testing.ts";

describe("replay", () => {
  it("derives the same state regardless of event order and duplicates", async () => {
    const s = await getScheduler();
    const a = ev({ cardId: "c1", answeredAt: "2026-01-01T10:00:00Z", rating: 3 });
    const b = ev({ cardId: "c1", answeredAt: "2026-01-06T10:00:00Z", rating: 1, correct: false });
    const c = ev({ cardId: "c2", answeredAt: "2026-01-02T10:00:00Z", rating: 4 });
    const one = replay(s, [a, b, c]);
    const two = replay(s, [c, b, a, b, a]);
    expect([...two.keys()].sort()).toEqual([...one.keys()].sort());
    for (const [k, v] of one) {
      const w = two.get(k)!;
      expect({ ...w.card, cardId: "" }, k).toEqual({ ...v.card, cardId: "" });
      expect(w.reviews).toBe(v.reviews);
    }
    const c1 = one.get(cardKey("t", "c1"))!;
    expect(c1.reviews).toBe(2);
    expect(c1.correct).toBe(1);
    expect(c1.lastRating).toBe(1);
    expect(c1.card.lapses).toBe(1);
    expect(c1.firstAt.toISOString()).toBe("2026-01-01T10:00:00.000Z");
  });

  it("schedules a Good answer days ahead and an Again answer within the day", async () => {
    const s = await getScheduler();
    const good = replay(s, [ev({ cardId: "g", answeredAt: "2026-01-01T00:00:00Z", rating: 3 })]);
    const again = replay(s, [
      ev({ cardId: "x", answeredAt: "2026-01-01T00:00:00Z", rating: 1, correct: false }),
    ]);
    const due = (m: typeof good, id: string) => m.get(cardKey("t", id))!.card.dueAt.getTime();
    const t0 = Date.parse("2026-01-01T00:00:00Z");
    expect(due(good, "g") - t0).toBeGreaterThan(24 * 3600e3);
    expect(due(again, "x") - t0).toBeLessThan(24 * 3600e3);
  });

  it("keys progress by deck and card", async () => {
    const s = await getScheduler();
    const m = replay(s, [
      ev({ deck: "d1", cardId: "same", answeredAt: "2026-01-01T00:00:00Z" }),
      ev({ deck: "d2", cardId: "same", answeredAt: "2026-01-01T00:00:00Z" }),
    ]);
    expect(m.size).toBe(2);
  });
});

describe("mergeEvents", () => {
  it("is a union by id in replay order, so merging another device's log is just replay", async () => {
    const s = await getScheduler();
    const shared = ev({ cardId: "c", answeredAt: "2026-01-01T00:00:00Z" });
    const phone = [shared, ev({ cardId: "c", answeredAt: "2026-01-03T00:00:00Z", rating: 1 })];
    const laptop = [shared, ev({ cardId: "c", answeredAt: "2026-01-02T00:00:00Z", rating: 4 })];
    const merged = mergeEvents(phone, laptop);
    expect(merged.map((e) => e.answeredAt)).toEqual([
      "2026-01-01T00:00:00Z",
      "2026-01-02T00:00:00Z",
      "2026-01-03T00:00:00Z",
    ]);
    expect(mergeEvents(laptop, phone)).toEqual(merged);
    expect(replay(s, merged).get(cardKey("t", "c"))!.reviews).toBe(3);
  });
});

describe("cardScore", () => {
  it("is 0 for unseen cards, higher after Good than after Again", async () => {
    const s = await getScheduler();
    const now = new Date("2026-01-01T01:00:00Z");
    const m = replay(s, [
      ev({ cardId: "g", answeredAt: "2026-01-01T00:00:00Z", rating: 3 }),
      ev({ cardId: "a", answeredAt: "2026-01-01T00:00:00Z", rating: 1, correct: false }),
    ]);
    expect(cardScore(s, undefined, now)).toBe(0);
    const g = cardScore(s, m.get(cardKey("t", "g")), now);
    const a = cardScore(s, m.get(cardKey("t", "a")), now);
    expect(g).toBeGreaterThan(a);
    expect(g).toBeLessThanOrEqual(1);
  });
});
