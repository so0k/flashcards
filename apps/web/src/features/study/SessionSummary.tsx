import type { BundledDeck, Card, Rating } from "@flashcards/schema";
import { Check, ExternalLink, RotateCcw, X } from "lucide-react";
import { Link } from "react-router";
import { courseSection, humanize } from "../../lib/queue.ts";
import { SkillBuilderLink } from "./CardParts.tsx";

export interface Answer {
  card: Card;
  correct: boolean;
  rating: Rating;
  chosen: Array<string> | undefined;
}

function chosenWhy(card: Card, chosen: ReadonlyArray<string> | undefined) {
  if (card.type !== "single" && card.type !== "multi") {
    return [];
  }
  return card.choices.filter((c) => !c.correct && chosen?.includes(c.text));
}

export function SessionSummary({
  deck,
  answers,
  exam,
  timeUp,
  unanswered,
  onRestart,
}: {
  deck: BundledDeck;
  answers: ReadonlyArray<Answer>;
  exam: boolean;
  timeUp: boolean;
  unanswered: number;
  onRestart: () => void;
}) {
  // Score the first answer per card (a requeued Again card does not double count).
  const first = new Map<string, Answer>();
  for (const a of answers) {
    if (!first.has(a.card.id)) {
      first.set(a.card.id, a);
    }
  }
  const scored = [...first.values()];
  const right = scored.filter((a) => a.correct).length;
  const pct = scored.length ? Math.round((right / scored.length) * 100) : 0;
  const weak = new Map<string, Card>();
  for (const a of scored) {
    if ((!a.correct || a.rating <= 2) && !weak.has(a.card.concept)) {
      weak.set(a.card.concept, a.card);
    }
  }
  return (
    <section data-testid="session-summary" aria-labelledby="summary-title">
      <h2 id="summary-title" className="text-2xl font-bold">
        {timeUp ? "Time is up" : "Session complete"}
      </h2>
      <p className="mt-2 text-lg" data-testid="summary-score" aria-live="polite">
        {right} of {scored.length} right ({pct}%)
        {unanswered > 0 ? `, ${unanswered} not answered` : ""}
      </p>

      {weak.size > 0 ? (
        <>
          <h3 className="mt-6 font-semibold">Concepts to brush up</h3>
          <ul className="mt-2 space-y-2" data-testid="brush-up-list">
            {[...weak.values()].map((card) => {
              const { course, section } = courseSection(deck, card);
              return (
                <li
                  key={card.concept}
                  className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                >
                  <span className="font-medium">{humanize(card.concept)}</span>
                  {course && (
                    <a
                      href={course.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 flex min-h-11 items-center gap-1 text-sm text-sky-700 underline dark:text-sky-300"
                    >
                      {course.title}
                      {section ? `, section "${section.title}"` : ""}
                      <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        scored.length > 0 && <p className="mt-4">Nothing to brush up from this session.</p>
      )}

      {exam && scored.length > 0 && (
        <>
          <h3 className="mt-6 font-semibold">Review your answers</h3>
          <ol className="mt-2 space-y-4" data-testid="exam-review">
            {scored.map((a) => (
              <li
                key={a.card.id}
                className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
              >
                <p className="flex items-start gap-2 font-medium">
                  {a.correct ? (
                    <Check aria-label="Right" className="size-5 shrink-0 text-emerald-700" />
                  ) : (
                    <X aria-label="Wrong" className="size-5 shrink-0 text-rose-700" />
                  )}
                  {a.card.prompt}
                </p>
                {chosenWhy(a.card, a.chosen).map((c) => (
                  <p key={c.text} className="mt-2 text-sm text-rose-900 dark:text-rose-200">
                    You picked “{c.text}”: {c.why}
                  </p>
                ))}
                {a.card.type === "order" && !a.correct && (
                  <ol className="mt-2 list-decimal pl-5 text-sm">
                    {a.card.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                )}
                <p className="mt-2 text-sm">{a.card.explain}</p>
                {!a.correct && (
                  <div className="mt-2">
                    <SkillBuilderLink deck={deck} card={a.card} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-sky-700 px-4 font-medium text-white"
        >
          <RotateCcw aria-hidden className="size-4" /> Study again
        </button>
        <Link
          to={`/${deck.id}`}
          className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 dark:border-slate-700"
        >
          Back to the deck
        </Link>
      </div>
    </section>
  );
}
