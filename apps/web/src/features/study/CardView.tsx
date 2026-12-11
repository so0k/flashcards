import type { BundledDeck, Card, Rating } from "@flashcards/schema";
import { motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import type { PanInfo } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  gradeChoices,
  gradeOrder,
  seededRandom,
  shuffle,
  shuffledSteps,
  suggestRating,
} from "../../lib/grading.ts";
import {
  CardSource,
  ChoiceList,
  FlipFaces,
  LearnMore,
  OrderList,
  SkillBuilderLink,
} from "./CardParts.tsx";

export interface CardResult {
  correct: boolean;
  rating: Rating;
  chosen: Array<string> | undefined;
  durationMs: number;
}

const RATINGS: ReadonlyArray<{ rating: Rating; label: string; key: string; tone: string }> = [
  { rating: 1, label: "Again", key: "again", tone: "bg-rose-700 hover:bg-rose-800" },
  { rating: 2, label: "Hard", key: "hard", tone: "bg-amber-700 hover:bg-amber-800" },
  { rating: 3, label: "Good", key: "good", tone: "bg-emerald-700 hover:bg-emerald-800" },
  { rating: 4, label: "Easy", key: "easy", tone: "bg-sky-700 hover:bg-sky-800" },
];
const KEY_RATING = new Map<string, Rating>([
  ["1", 1],
  ["2", 2],
  ["3", 3],
  ["4", 4],
  ["ArrowLeft", 1],
  ["ArrowRight", 3],
  ["ArrowUp", 4],
]);
const SWIPE = 100;

/** Keys typed into a focused control (button, link, field) keep their native meaning. */
const inControl = () =>
  Boolean(document.activeElement?.closest("button, a, input, textarea, select, [contenteditable]"));

export function CardView({
  deck,
  card,
  seed,
  exam,
  onDone,
}: {
  deck: BundledDeck;
  card: Card;
  seed: string;
  exam: boolean;
  onDone: (r: CardResult) => void;
}) {
  const [started] = useState(() => performance.now());
  const [revealed, setRevealed] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [order, setOrder] = useState<Array<string>>(() =>
    card.type === "order" ? shuffledSteps(card, seededRandom(`${seed}/${card.id}`)) : [],
  );
  const choices = useMemo(
    () =>
      card.type === "single" || card.type === "multi"
        ? shuffle(card.choices, seededRandom(`${seed}/${card.id}`))
        : [],
    [card, seed],
  );
  const graded = card.type !== "flip";
  const correct = !revealed
    ? undefined
    : card.type === "single" || card.type === "multi"
      ? gradeChoices(card, [...selected])
      : card.type === "order"
        ? gradeOrder(card, order)
        : undefined;
  const suggested = correct === undefined ? undefined : suggestRating(correct);
  const ratingRefs = useRef(new Map<Rating, HTMLButtonElement>());

  const chosen = useCallback(
    () =>
      card.type === "order"
        ? order
        : card.type === "flip"
          ? undefined
          : choices.filter((c) => selected.has(c.text)).map((c) => c.text),
    [card.type, choices, order, selected],
  );

  const finish = useCallback(
    (rating: Rating, isCorrect: boolean) =>
      onDone({
        rating,
        correct: isCorrect,
        chosen: chosen(),
        durationMs: Math.round(Math.min(86_400_000, performance.now() - started)),
      }),
    [chosen, onDone, started],
  );

  const rate = useCallback(
    (rating: Rating) => {
      if (!revealed) {
        return;
      }
      finish(rating, correct ?? rating >= 2);
    },
    [correct, finish, revealed],
  );

  const reveal = useCallback(() => {
    if (card.type === "flip") {
      setFlipped(true);
      setRevealed(true);
      return;
    }
    if (exam) {
      const ok =
        card.type === "order" ? gradeOrder(card, order) : gradeChoices(card, [...selected]);
      finish(suggestRating(ok), ok);
      return;
    }
    setRevealed(true);
  }, [card, exam, finish, order, selected]);

  // After the reveal, put focus on the prefilled rating: Enter accepts it.
  useEffect(() => {
    if (revealed) {
      ratingRefs.current.get(suggested ?? 3)?.focus({ preventScroll: true });
    }
  }, [revealed, suggested]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) {
        return;
      }
      if (!revealed) {
        if (card.type === "flip" && e.key === " " && !inControl()) {
          e.preventDefault();
          reveal();
        }
        return;
      }
      const r = KEY_RATING.get(e.key);
      if (r) {
        e.preventDefault();
        rate(r);
      } else if (card.type === "flip" && e.key === " " && !inControl()) {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [card.type, rate, reveal, revealed]);

  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], reduce ? [0, 0] : [-8, 8]);
  // Horizontal swipes only (Easy stays on the button and keyboard): vertical moves scroll the page.
  const onDragEnd = (_: unknown, info: PanInfo) => {
    const { x: dx, y: dy } = info.offset;
    if (Math.abs(dx) <= Math.abs(dy)) {
      return;
    }
    if (dx > SWIPE) {
      rate(3);
    } else if (dx < -SWIPE) {
      rate(1);
    }
  };
  const canSwipe = revealed && !exam;
  const canCheck = card.type === "order" || (card.type !== "flip" && selected.size > 0);

  const toggle = (text: string) =>
    setSelected((prev) => {
      if (card.type === "single") {
        return new Set([text]);
      }
      const next = new Set(prev);
      if (next.has(text)) {
        next.delete(text);
      } else {
        next.add(text);
      }
      return next;
    });

  const resultText =
    !revealed || card.type === "flip" ? "" : correct ? "Correct." : "Not quite. See why below.";

  return (
    <div className="pb-48">
      <motion.div
        data-testid="card"
        data-type={card.type}
        data-revealed={revealed}
        drag={canSwipe ? "x" : false}
        dragSnapToOrigin
        dragElastic={0.5}
        dragMomentum={false}
        onDragEnd={onDragEnd}
        style={{ x, rotate, touchAction: "pan-y" }}
        className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${canSwipe ? "cursor-grab" : ""}`}
      >
        <CardSource deck={deck} card={card} />
        {card.type === "flip" ? (
          <FlipFaces
            card={card}
            flipped={flipped}
            onFlip={() => (revealed ? setFlipped((f) => !f) : reveal())}
          />
        ) : (
          <>
            <h2 className="mb-3 text-lg font-medium" data-testid="card-prompt">
              {card.prompt}
            </h2>
            {card.type === "order" ? (
              <OrderList card={card} order={order} revealed={revealed} onChange={setOrder} />
            ) : (
              <ChoiceList
                card={card}
                choices={choices}
                selected={selected}
                revealed={revealed}
                onToggle={toggle}
              />
            )}
          </>
        )}
      </motion.div>

      <p aria-live="polite" role="status" className="sr-only" data-testid="result-live">
        {resultText}
      </p>

      {revealed && (
        <section className="mt-4 space-y-3" aria-label="Explanation">
          {graded && (
            <p
              data-testid="result"
              data-correct={String(correct)}
              className={`text-lg font-semibold ${correct ? "text-emerald-800 dark:text-emerald-300" : "text-rose-800 dark:text-rose-300"}`}
            >
              {correct ? "Correct" : "Not quite"}
            </p>
          )}
          {graded && !correct && card.type === "order" && (
            <div>
              <h3 className="font-medium">The right order</h3>
              <ol className="mt-1 list-decimal pl-5" data-testid="correct-order">
                {card.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </div>
          )}
          <p data-testid="explanation">{card.explain}</p>
          {(!correct || card.type === "flip") && <SkillBuilderLink deck={deck} card={card} />}
          <LearnMore links={card.learnMore} />
        </section>
      )}

      <div
        data-testid="action-bar"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95"
      >
        <div className="mx-auto max-w-xl px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {!revealed ? (
            card.type === "flip" ? (
              <button
                type="button"
                data-testid="reveal"
                onClick={reveal}
                className="min-h-12 w-full rounded-xl bg-sky-700 font-semibold text-white hover:bg-sky-800"
              >
                Show answer <span className="text-sm font-normal opacity-80">(Space)</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="check"
                onClick={reveal}
                disabled={!canCheck}
                className="min-h-12 w-full rounded-xl bg-sky-700 font-semibold text-white hover:bg-sky-800 disabled:opacity-40"
              >
                {exam ? "Submit" : "Check"}
              </button>
            )
          ) : (
            <>
              <p
                id="rating-help"
                className="mb-2 text-center text-xs text-slate-600 dark:text-slate-400"
              >
                {suggested
                  ? `Prefilled from your answer: ${RATINGS[suggested - 1].label}. Adjust if you like.`
                  : "How well did you know it?"}{" "}
                Swipe right Good, left Again, or press 1-4.
              </p>
              <div role="group" aria-label="Rate this card" className="grid grid-cols-4 gap-2">
                {RATINGS.map((r) => (
                  <button
                    key={r.rating}
                    ref={(el) => {
                      if (el) {
                        ratingRefs.current.set(r.rating, el);
                      }
                    }}
                    type="button"
                    data-testid={`rate-${r.key}`}
                    data-suggested={suggested === r.rating || undefined}
                    aria-describedby="rating-help"
                    onClick={() => rate(r.rating)}
                    className={`flex min-h-12 flex-col items-center justify-center rounded-xl text-sm font-semibold text-white ${r.tone} ${suggested === r.rating ? "ring-4 ring-offset-2 ring-slate-900 ring-offset-white dark:ring-white dark:ring-offset-slate-950" : ""}`}
                  >
                    {r.label}
                    <span className="text-[10px] font-normal opacity-80">{r.rating}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
