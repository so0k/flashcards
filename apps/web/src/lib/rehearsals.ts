import type { ReviewEvent } from "@flashcards/schema";
import { sortEvents } from "./fsrs.ts";

/** A gap longer than this between two answers in a deck starts a new rehearsal. */
export const REHEARSAL_GAP_MS = 30 * 60 * 1000;

export interface Rehearsal {
  deck: string;
  start: Date;
  end: Date;
  answers: number;
  correct: number;
  cards: number;
}

/** Sessions ("rehearsals") derived from the event log, so they sync with it. Newest first. */
export function rehearsals(
  events: Iterable<ReviewEvent>,
  gapMs = REHEARSAL_GAP_MS,
): Array<Rehearsal> {
  const open = new Map<string, Rehearsal & { ids: Set<string> }>();
  const done: Array<Rehearsal & { ids: Set<string> }> = [];
  for (const e of sortEvents(events)) {
    const at = new Date(e.answeredAt);
    let r = open.get(e.deck);
    if (!r || at.getTime() - r.end.getTime() > gapMs) {
      r = { deck: e.deck, start: at, end: at, answers: 0, correct: 0, cards: 0, ids: new Set() };
      open.set(e.deck, r);
      done.push(r);
    }
    r.end = at;
    r.answers += 1;
    r.correct += e.correct ? 1 : 0;
    r.ids.add(e.cardId);
    r.cards = r.ids.size;
  }
  return done.map(({ ids: _ids, ...r }) => r).sort((a, b) => b.start.getTime() - a.start.getTime());
}
