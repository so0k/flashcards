import type { Card, Rating } from "@flashcards/schema";

export type ChoiceCard = Extract<Card, { type: "single" | "multi" }>;
export type OrderCard = Extract<Card, { type: "order" }>;

/** Correct when the chosen set equals the set of correct choices (by text). */
export function gradeChoices(card: ChoiceCard, chosen: ReadonlyArray<string>): boolean {
  const want = new Set(card.choices.filter((c) => c.correct).map((c) => c.text));
  const got = new Set(chosen);
  return got.size === want.size && [...got].every((t) => want.has(t));
}

export function gradeOrder(card: OrderCard, order: ReadonlyArray<string>): boolean {
  return order.length === card.steps.length && order.every((s, i) => s === card.steps[i]);
}

/** Prefilled FSRS rating for graded cards; the player may change it. */
export const suggestRating = (correct: boolean): Rating => (correct ? 3 : 1);

/** Deterministic PRNG (mulberry32 over an FNV-1a hash of the seed). */
export function seededRandom(seed: string): () => number {
  let h = 0x81_1c_9d_c5;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 0x01_00_01_93);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function shuffle<T>(items: ReadonlyArray<T>, rand: () => number): Array<T> {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Shuffled steps for an order card that never start out already solved. */
export function shuffledSteps(card: OrderCard, rand: () => number): Array<string> {
  for (let i = 0; i < 10; i++) {
    const s = shuffle(card.steps, rand);
    if (!gradeOrder(card, s)) {
      return s;
    }
  }
  return [...card.steps.slice(1), card.steps[0]];
}
