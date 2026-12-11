// FSRS card state is never stored: it is derived by replaying the append-only ReviewEvent log.
import type { ReviewEvent } from "@flashcards/schema";
import { DefaultScheduler } from "ts-fsrs";

const create = () => DefaultScheduler({ version: "FSRS-7", enableFuzz: false });
export type Scheduler = Awaited<ReturnType<typeof create>>;
export type FsrsCard = ReturnType<Scheduler["review"]>["card"];

let scheduler: Promise<Scheduler> | undefined;
/** Fuzz off: replay must give the same schedule on every device. */
export const getScheduler = () => (scheduler ??= create());

export interface CardProgress {
  card: FsrsCard;
  reviews: number;
  correct: number;
  lastRating: ReviewEvent["rating"];
  lastCorrect: boolean;
  firstAt: Date;
  lastAt: Date;
}

/** Map key of a card's progress: card ids are unique within a deck only. */
export const cardKey = (deck: string, cardId: string) => `${deck}/${cardId}`;

/** Events by time, ties broken by id: the same order on every device. */
export function sortEvents(events: Iterable<ReviewEvent>): Array<ReviewEvent> {
  return [...events].sort(
    (a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt) || a.id.localeCompare(b.id),
  );
}

/** Union by event id (events are immutable, so either copy wins), in replay order. */
export function mergeEvents(...logs: Array<Iterable<ReviewEvent>>): Array<ReviewEvent> {
  const byId = new Map<string, ReviewEvent>();
  for (const log of logs) {
    for (const e of log) {
      if (!byId.has(e.id)) {
        byId.set(e.id, e);
      }
    }
  }
  return sortEvents(byId.values());
}

/** Pure: the same events (in any order, with duplicates) give the same progress. */
export function replay(s: Scheduler, events: Iterable<ReviewEvent>): Map<string, CardProgress> {
  const out = new Map<string, CardProgress>();
  for (const e of mergeEvents(events)) {
    const now = new Date(e.answeredAt);
    const key = cardKey(e.deck, e.cardId);
    const prev = out.get(key);
    const { card } = s.review({ card: prev?.card ?? s.newCard({ now }), grade: e.rating, now });
    out.set(key, {
      card,
      reviews: (prev?.reviews ?? 0) + 1,
      correct: (prev?.correct ?? 0) + (e.correct ? 1 : 0),
      lastRating: e.rating,
      lastCorrect: e.correct,
      firstAt: prev?.firstAt ?? now,
      lastAt: now,
    });
  }
  return out;
}

/** 0..1: recall probability now, weighted by how settled the memory is; a lapse halves it. */
export function cardScore(s: Scheduler, p: CardProgress | undefined, now: Date): number {
  if (!p || !p.card.lastReviewAt) {
    return 0;
  }
  const elapsed = Math.max(0, s.chrono.difference(p.card.lastReviewAt, now));
  const recall = s.model.forgettingCurve(p.card, elapsed);
  const settled = Math.min(1, p.card.stability / 21);
  const score = recall * (0.4 + 0.6 * settled) * (p.lastRating === 1 ? 0.5 : 1);
  return Math.max(0, Math.min(1, score));
}

/** A concept counts as known well at or above this mean card score. */
export const KNOW_WELL = 0.5;
