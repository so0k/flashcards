import type { Card } from "./content.ts";

// Answer-length guard: a correct choice that stands out by length can be picked without knowing the content.
export const MAX_RATIO = 1.25;
export const MAX_EXTRA_WORDS = 2;
export const MAX_LONGEST_SHARE = 0.5;
export const MIN_CARDS_FOR_SHARE = 6;

const words = (s: string) => s.trim().split(/\s+/).length;

/** Returns one message per problem, each prefixed with `file`. */
export function checkChoiceBalance(cards: Array<Card>, file: string): Array<string> {
  const errors: Array<string> = [];
  let singles = 0;
  let longest = 0;
  cards.forEach((card, i) => {
    if (card.type !== "single" && card.type !== "multi") {
      return;
    }
    const right = card.choices.filter((c) => c.correct).map((c) => words(c.text));
    const wrong = card.choices.filter((c) => !c.correct).map((c) => words(c.text));
    const maxRight = Math.max(...right);
    const maxWrong = Math.max(...wrong);
    if (maxRight > maxWrong * MAX_RATIO && maxRight - maxWrong > MAX_EXTRA_WORDS) {
      errors.push(
        `${file}[${i}].choices: the correct choice has ${maxRight} words, the longest wrong one ${maxWrong}; ` +
          `keep it within ${MAX_RATIO}x and ${MAX_EXTRA_WORDS} words of the longest wrong choice`,
      );
    }
    if (card.type === "single") {
      singles++;
      const all = card.choices.map((c) => words(c.text));
      if (maxRight === Math.max(...all) && all.filter((n) => n === maxRight).length === 1) {
        longest++;
      }
    }
  });
  if (singles >= MIN_CARDS_FOR_SHARE && longest / singles > MAX_LONGEST_SHARE) {
    errors.push(
      `${file}: the correct choice is the single longest on ${longest} of ${singles} single-answer cards ` +
        `(limit ${MAX_LONGEST_SHARE * 100}%); lengthen the wrong choices or trim the right ones`,
    );
  }
  return errors;
}
