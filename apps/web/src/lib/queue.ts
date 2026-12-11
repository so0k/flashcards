// Session queue builders. Pure: deck + derived progress + clock in, card ids out.
import type { BundledDeck, Card, Course } from "@flashcards/schema";
import { cardKey, cardMastery, KNOW_WELL } from "./fsrs.ts";
import type { CardProgress, Mastery, Scheduler } from "./fsrs.ts";
import { shuffle } from "./grading.ts";

export type Progress = ReadonlyMap<string, CardProgress>;
export const NEW_PER_DAY = 20;
export const BRUSH_UP_CONCEPTS = 10;
export const EXAM_SIZE = 15;
export const EXAM_SECONDS_PER_CARD = 45;

const startOfDay = (now: Date) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
};

/** Cards in lesson order: deck course order, then section order, then file order. */
export function lessonOrder(deck: BundledDeck): Array<Card> {
  const courseIdx = new Map(deck.courses.map((c, i) => [c, i]));
  const sectionIdx = new Map<string, number>();
  for (const course of deck.courseList) {
    course.sections.forEach((s, i) => sectionIdx.set(`${course.id}/${s.id}`, i));
  }
  return deck.cards
    .map((card, i) => ({ card, i }))
    .sort(
      (a, b) =>
        (courseIdx.get(a.card.course) ?? 0) - (courseIdx.get(b.card.course) ?? 0) ||
        (sectionIdx.get(`${a.card.course}/${a.card.section}`) ?? 0) -
          (sectionIdx.get(`${b.card.course}/${b.card.section}`) ?? 0) ||
        a.i - b.i,
    )
    .map((x) => x.card);
}

/** Cards first answered today (local day): they count against the new-card cap. */
export function newIntroducedToday(deck: BundledDeck, progress: Progress, now: Date): number {
  const day = startOfDay(now).getTime();
  return deck.cards.filter((c) => {
    const p = progress.get(cardKey(deck.id, c.id));
    return p !== undefined && p.firstAt.getTime() >= day;
  }).length;
}

/** Due today: reviews whose FSRS due time has passed (oldest first), then new cards in lesson order. */
export function dueQueue(
  deck: BundledDeck,
  progress: Progress,
  now: Date,
  newPerDay = NEW_PER_DAY,
): Array<string> {
  const reviews = deck.cards
    .map((c) => ({ id: c.id, p: progress.get(cardKey(deck.id, c.id)) }))
    .filter((x) => x.p !== undefined && x.p.card.dueAt.getTime() <= now.getTime())
    .sort((a, b) => a.p!.card.dueAt.getTime() - b.p!.card.dueAt.getTime())
    .map((x) => x.id);
  const room = Math.max(0, newPerDay - newIntroducedToday(deck, progress, now));
  const fresh = lessonOrder(deck)
    .filter((c) => !progress.has(cardKey(deck.id, c.id)))
    .slice(0, room)
    .map((c) => c.id);
  return [...reviews, ...fresh];
}

export interface ConceptScore {
  concept: string;
  course: string;
  section: string;
  /** Share of the concept's cards that are known well (0..1). */
  score: number;
  seen: number;
  total: number;
  brushUp: number;
  /** brush-up if any card needs it, know-well at KNOW_WELL or more, else learning. */
  level: Mastery;
}

/** Per concept: share of cards known well (unseen cards count), in lesson order of first appearance. */
export function conceptScores(
  s: Scheduler,
  deck: BundledDeck,
  progress: Progress,
  now: Date,
  cards: ReadonlyArray<Card> = deck.cards,
): Array<ConceptScore> {
  const byConcept = new Map<string, ConceptScore & { well: number }>();
  const inScope = new Set(cards.map((c) => c.id));
  for (const card of lessonOrder(deck)) {
    if (!inScope.has(card.id)) {
      continue;
    }
    const p = progress.get(cardKey(deck.id, card.id));
    const m = cardMastery(s, p, now);
    const entry = byConcept.get(card.concept) ?? {
      concept: card.concept,
      course: card.course,
      section: card.section,
      score: 0,
      seen: 0,
      total: 0,
      brushUp: 0,
      level: "learning",
      well: 0,
    };
    entry.total += 1;
    entry.seen += p ? 1 : 0;
    entry.well += m === "know-well" ? 1 : 0;
    entry.brushUp += m === "brush-up" ? 1 : 0;
    byConcept.set(card.concept, entry);
  }
  return [...byConcept.values()].map(({ well, ...c }) => {
    const score = well / c.total;
    const level: Mastery =
      c.brushUp > 0 ? "brush-up" : score >= KNOW_WELL ? "know-well" : "learning";
    return { ...c, score, level };
  });
}

/** Share of the cards that are known well (0..1). */
export function mastery(
  s: Scheduler,
  deck: BundledDeck,
  progress: Progress,
  now: Date,
  cards: ReadonlyArray<Card> = deck.cards,
): number {
  if (cards.length === 0) {
    return 0;
  }
  const well = cards.filter(
    (c) => cardMastery(s, progress.get(cardKey(deck.id, c.id)), now) === "know-well",
  ).length;
  return well / cards.length;
}

/** The weakest concepts: seen ones (most cards to brush up, then lowest score), then unseen ones. */
export function weakestConcepts(
  scores: ReadonlyArray<ConceptScore>,
  n = BRUSH_UP_CONCEPTS,
): Array<string> {
  const seen = scores
    .filter((c) => c.seen > 0)
    .sort((a, b) => b.brushUp - a.brushUp || a.score - b.score);
  const unseen = scores.filter((c) => c.seen === 0);
  return [...seen, ...unseen].slice(0, n).map((c) => c.concept);
}

/** Brush up: every card of the weakest concepts, in lesson order. */
export function brushUpQueue(deck: BundledDeck, concepts: ReadonlyArray<string>): Array<string> {
  const wanted = new Set(concepts);
  return lessonOrder(deck)
    .filter((c) => wanted.has(c.concept))
    .map((c) => c.id);
}

/** Course run: one course in lesson order. */
export function courseQueue(deck: BundledDeck, courseId: string): Array<string> {
  return lessonOrder(deck)
    .filter((c) => c.course === courseId)
    .map((c) => c.id);
}

/** Exam drill: gradeable difficulty 2/3 cards, shuffled. Flip cards are self-rated, so left out. */
export function examQueue(deck: BundledDeck, rand: () => number, n = EXAM_SIZE): Array<string> {
  const pool = deck.cards.filter((c) => c.difficulty >= 2 && c.type !== "flip");
  return shuffle(pool, rand)
    .slice(0, n)
    .map((c) => c.id);
}

export const findCourse = (deck: BundledDeck, id: string): Course | undefined =>
  deck.courseList.find((c) => c.id === id);

export const findSection = (course: Course | undefined, id: string) =>
  course?.sections.find((s) => s.id === id);

/** "code-change-risk-analysis" -> "Code change risk analysis". */
export const humanize = (slug: string) =>
  slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll("-", " ");

export function courseSection(deck: BundledDeck, card: Card) {
  const course = findCourse(deck, card.course);
  return { course, section: findSection(course, card.section) };
}
