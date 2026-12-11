// Test helpers (imported by *.test.ts only).
import type { BundledDeck, Card, ReviewEvent } from "@flashcards/schema";

let n = 0;
export function ev(
  partial: Partial<ReviewEvent> & Pick<ReviewEvent, "cardId" | "answeredAt">,
): ReviewEvent {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    deck: "t",
    rating: 3,
    correct: true,
    durationMs: 1000,
    ...partial,
  };
}

const flip = (
  id: string,
  course: string,
  section: string,
  concept: string,
  difficulty: 1 | 2 | 3 = 1,
): Card => ({
  id,
  course,
  section,
  concept,
  type: "flip",
  difficulty,
  prompt: `Prompt ${id}`,
  answer: `Answer ${id}`,
  explain: `Explain ${id}`,
});

const single = (
  id: string,
  course: string,
  section: string,
  concept: string,
  difficulty: 1 | 2 | 3 = 2,
): Card => ({
  id,
  course,
  section,
  concept,
  type: "single",
  difficulty,
  prompt: `Prompt ${id}`,
  choices: [
    { text: "right", correct: true },
    { text: "wrong-a", correct: false, why: "because a" },
    { text: "wrong-b", correct: false, why: "because b" },
  ],
  explain: `Explain ${id}`,
});

/** Two courses (b listed first in the deck), cards deliberately out of lesson order in the file. */
export function testDeck(): BundledDeck {
  return {
    id: "t",
    title: "Test",
    tagline: "Test deck",
    contentAsOf: "2026-12-11",
    icon: "bot",
    accent: "#000000",
    courses: ["b", "a"],
    fixture: true,
    courseList: [
      {
        id: "b",
        title: "Course B",
        url: "https://example.com/b",
        sections: [
          { id: "s1", title: "B1" },
          { id: "s2", title: "B2" },
        ],
      },
      {
        id: "a",
        title: "Course A",
        url: "https://example.com/a",
        sections: [{ id: "s1", title: "A1" }],
      },
    ],
    cards: [
      flip("a-1", "a", "s1", "alpha"),
      single("b-2", "b", "s2", "beta", 3),
      flip("b-1", "b", "s1", "gamma"),
      single("a-2", "a", "s1", "alpha", 2),
      flip("b-3", "b", "s2", "beta", 2),
    ],
  };
}
