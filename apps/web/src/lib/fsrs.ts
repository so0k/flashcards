// FSRS card state is never stored: it is derived by replaying the append-only ReviewEvent log.
import type { ReviewEvent } from "@flashcards/schema";
import { DefaultScheduler, State } from "ts-fsrs";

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
  /** The ratings of the last two reviews, oldest first. */
  recent: ReadonlyArray<ReviewEvent["rating"]>;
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
      recent: [...(prev?.recent ?? []), e.rating].slice(-2),
      lastCorrect: e.correct,
      firstAt: prev?.firstAt ?? now,
      lastAt: now,
    });
  }
  return out;
}

/** FSRS recall probability now (0..1); 0 for unseen cards. */
export function retrievability(s: Scheduler, p: CardProgress | undefined, now: Date): number {
  if (!p || !p.card.lastReviewAt) {
    return 0;
  }
  const elapsed = Math.max(0, s.chrono.difference(p.card.lastReviewAt, now));
  return Math.max(0, Math.min(1, s.model.forgettingCurve(p.card, elapsed)));
}

export type Mastery = "learning" | "brush-up" | "know-well";
export const KNOW_WELL_STABILITY_DAYS = 7;
export const BRUSH_UP_RETRIEVABILITY = 0.7;

export interface MasteryInput {
  state: State;
  stability: number;
  lastRating: ReviewEvent["rating"];
  /** An Again rating in the last two reviews. */
  recentLapse: boolean;
  retrievability: number;
}

/** Brush up wins over know well: a recent lapse or a fading memory needs a review first. */
export function classifyMastery(m: MasteryInput): Mastery {
  if (m.recentLapse || m.retrievability < BRUSH_UP_RETRIEVABILITY) {
    return "brush-up";
  }
  if (m.state === State.Review && m.stability >= KNOW_WELL_STABILITY_DAYS && m.lastRating >= 3) {
    return "know-well";
  }
  return "learning";
}

/** A seen card's mastery now; undefined for unseen cards. */
export function cardMastery(
  s: Scheduler,
  p: CardProgress | undefined,
  now: Date,
): Mastery | undefined {
  if (!p) {
    return undefined;
  }
  return classifyMastery({
    state: p.card.state,
    stability: p.card.stability,
    lastRating: p.lastRating,
    recentLapse: p.recent.includes(1),
    retrievability: retrievability(s, p, now),
  });
}

/** A concept is listed as known well when this share of its cards is (and none needs brushing up). */
export const KNOW_WELL = 0.5;
