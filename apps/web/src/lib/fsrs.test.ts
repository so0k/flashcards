import { describe, expect, it } from "vite-plus/test";
import { State } from "ts-fsrs";
import {
  BRUSH_UP_RETRIEVABILITY,
  cardKey,
  cardMastery,
  classifyMastery,
  getScheduler,
  KNOW_WELL_STABILITY_DAYS,
  mergeEvents,
  replay,
  retrievability,
} from "./fsrs.ts";
import type { MasteryInput } from "./fsrs.ts";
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

describe("classifyMastery", () => {
  const settled: MasteryInput = {
    state: State.Review,
    stability: KNOW_WELL_STABILITY_DAYS,
    lastRating: 3,
    recentLapse: false,
    retrievability: 0.9,
  };

  it("knows a card well in Review with stability >= 7 days and a last rating >= Good", () => {
    expect(classifyMastery(settled), "at the thresholds").toBe("know-well");
    expect(classifyMastery({ ...settled, lastRating: 4 }), "Easy counts").toBe("know-well");
    expect(classifyMastery({ ...settled, stability: 6.99 }), "stability below 7 d").toBe(
      "learning",
    );
    expect(classifyMastery({ ...settled, lastRating: 2 }), "last rating Hard").toBe("learning");
    expect(classifyMastery({ ...settled, state: State.Learning }), "Learning state").toBe(
      "learning",
    );
    expect(classifyMastery({ ...settled, state: State.Relearning }), "Relearning state").toBe(
      "learning",
    );
  });

  it("needs a brush up after a recent lapse or when retrievability drops below 0.7", () => {
    expect(classifyMastery({ ...settled, recentLapse: true }), "lapse").toBe("brush-up");
    expect(
      classifyMastery({ ...settled, retrievability: BRUSH_UP_RETRIEVABILITY - 0.001 }),
      "R just below 0.7",
    ).toBe("brush-up");
    expect(
      classifyMastery({ ...settled, retrievability: BRUSH_UP_RETRIEVABILITY }),
      "R at 0.7",
    ).toBe("know-well");
  });
});

const at = (ms: number) => new Date(ms).toISOString();

describe("cardMastery", () => {
  const day = 864e5;
  const t0 = Date.parse("2026-01-01T00:00:00Z");

  it("does not call one Good answer known well", async () => {
    const s = await getScheduler();
    const m = replay(s, [ev({ cardId: "g", answeredAt: at(t0), rating: 3 })]);
    const p = m.get(cardKey("t", "g"));
    expect(cardMastery(s, undefined, new Date(t0)), "unseen").toBeUndefined();
    expect(p!.card.stability, "one Good stays under 7 days").toBeLessThan(7);
    expect(cardMastery(s, p, new Date(t0 + 3600e3)), "one Good").toBe("learning");
  });

  it("knows a card well after Good reviews on schedule, and asks for a brush up once it fades", async () => {
    const s = await getScheduler();
    let events = [ev({ cardId: "g", answeredAt: at(t0), rating: 3 })];
    let p = replay(s, events).get(cardKey("t", "g"))!;
    events = [...events, ev({ cardId: "g", answeredAt: at(p.card.dueAt.getTime()), rating: 3 })];
    p = replay(s, events).get(cardKey("t", "g"))!;
    const after = new Date(p.lastAt.getTime() + 3600e3);
    expect(p.card.stability, "two Goods on schedule pass 7 days").toBeGreaterThanOrEqual(7);
    expect(cardMastery(s, p, after), "settled").toBe("know-well");
    const later = new Date(p.lastAt.getTime() + 1000 * day);
    expect(retrievability(s, p, later), "1000 days later").toBeLessThan(BRUSH_UP_RETRIEVABILITY);
    expect(cardMastery(s, p, later), "faded").toBe("brush-up");
  });

  it("asks for a brush up while an Again is among the last two reviews", async () => {
    const s = await getScheduler();
    const events = [
      ev({ cardId: "x", answeredAt: at(t0), rating: 1, correct: false }),
      ev({ cardId: "x", answeredAt: at(t0 + 600e3), rating: 3 }),
    ];
    const p = replay(s, events).get(cardKey("t", "x"))!;
    expect(p.recent, "last two ratings").toEqual([1, 3]);
    expect(cardMastery(s, p, new Date(t0 + 700e3)), "Again then Good").toBe("brush-up");
    const p3 = replay(s, [...events, ev({ cardId: "x", answeredAt: at(t0 + 800e3), rating: 3 })]);
    expect(
      cardMastery(s, p3.get(cardKey("t", "x")), new Date(t0 + 900e3)),
      "lapse out of the window",
    ).toBe("learning");
  });
});
