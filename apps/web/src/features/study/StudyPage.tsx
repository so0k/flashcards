import type { BundledDeck, Card, Rating, ReviewEvent } from "@flashcards/schema";
import { Timer, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { progressStore, useProgress } from "../../lib/app.ts";
import { findDeck } from "../../lib/decks.ts";
import { seededRandom } from "../../lib/grading.ts";
import type { ProgressSnapshot } from "../../lib/progress.ts";
import {
  brushUpQueue,
  conceptScores,
  courseQueue,
  dueQueue,
  EXAM_SECONDS_PER_CARD,
  examQueue,
  findCourse,
  weakestConcepts,
} from "../../lib/queue.ts";
import { NotFoundPage } from "../NotFoundPage.tsx";
import { CardView } from "./CardView.tsx";
import type { CardResult } from "./CardView.tsx";
import { SessionSummary } from "./SessionSummary.tsx";
import type { Answer } from "./SessionSummary.tsx";

export type Mode = "due" | "brush-up" | "course" | "exam";
const MODES = new Set<string>(["due", "brush-up", "course", "exam"] satisfies Array<Mode>);
const isMode = (m: string): m is Mode => MODES.has(m);
const TITLES: Record<Mode, string> = {
  due: "Due today",
  "brush-up": "Brush up",
  course: "Course run",
  exam: "Exam drill",
};

function buildQueue(
  deck: BundledDeck,
  mode: Mode,
  courseId: string | null,
  snap: ProgressSnapshot,
  seed: string,
): Array<string> {
  const now = new Date();
  switch (mode) {
    case "due":
      return dueQueue(deck, snap.progress, now);
    case "brush-up":
      return brushUpQueue(
        deck,
        weakestConcepts(conceptScores(snap.scheduler!, deck, snap.progress, now)),
      );
    case "course":
      return courseId ? courseQueue(deck, courseId) : [];
    case "exam":
      return examQueue(deck, seededRandom(seed));
  }
}

export function StudyPage() {
  const { deckId = "", mode = "" } = useParams();
  const [params] = useSearchParams();
  const deck = findDeck(deckId);
  const snap = useProgress();
  const [run, setRun] = useState(0);
  const courseId = params.get("course");
  if (!deck || !isMode(mode) || (mode === "course" && !findCourse(deck, courseId ?? ""))) {
    return <NotFoundPage />;
  }
  if (snap.status !== "ready") {
    return <p className="mt-8 text-center text-slate-600">Loading your progress</p>;
  }
  return (
    <Session
      key={`${deck.id}/${mode}/${courseId}/${run}`}
      deck={deck}
      mode={mode}
      courseId={courseId}
      onRestart={() => setRun((r) => r + 1)}
    />
  );
}

function Session({
  deck,
  mode,
  courseId,
  onRestart,
}: {
  deck: BundledDeck;
  mode: Mode;
  courseId: string | null;
  onRestart: () => void;
}) {
  const snap = useProgress();
  const [seed] = useState(() => crypto.randomUUID());
  // The queue is fixed when the session starts; answers update progress but not this list.
  const [queue, setQueue] = useState(() => buildQueue(deck, mode, courseId, snap, seed));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Array<Answer>>([]);
  const [timeUp, setTimeUp] = useState(false);
  const requeued = useRef(new Set<string>());
  const exam = mode === "exam";
  const total = queue.length;
  const [deadline] = useState(() => Date.now() + total * EXAM_SECONDS_PER_CARD * 1000);
  const [remaining, setRemaining] = useState(total * EXAM_SECONDS_PER_CARD);
  const cards = useMemo(() => new Map(deck.cards.map((c) => [c.id, c])), [deck]);
  const finished = timeUp || index >= queue.length;

  useEffect(() => {
    if (!exam || finished) {
      return;
    }
    const t = setInterval(() => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        setTimeUp(true);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [deadline, exam, finished]);

  const card: Card | undefined = cards.get(queue[index] ?? "");

  const onDone = (r: CardResult) => {
    if (!card) {
      return;
    }
    const event: ReviewEvent = {
      id: crypto.randomUUID(),
      deck: deck.id,
      cardId: card.id,
      rating: r.rating,
      correct: r.correct,
      answeredAt: new Date().toISOString(),
      durationMs: r.durationMs,
    };
    if (r.chosen) {
      event.chosen = r.chosen;
    }
    void progressStore.record(event);
    setAnswers((a) => [...a, { card, correct: r.correct, rating: r.rating, chosen: r.chosen }]);
    // An Again card comes back once at the end of the session (FSRS relearning step).
    if (!exam && r.rating === (1 satisfies Rating) && !requeued.current.has(card.id)) {
      requeued.current.add(card.id);
      setQueue((q) => [...q, card.id]);
    }
    setIndex((i) => i + 1);
    scrollTo({ top: 0 });
  };

  const heading = (
    <div className="mt-2 flex items-center gap-3">
      <Link
        to={`/${deck.id}`}
        aria-label="End session"
        className="grid size-11 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <X aria-hidden className="size-5" />
      </Link>
      <div className="flex-1">
        <h1 className="text-sm font-semibold">
          {TITLES[mode]}
          {mode === "course" && courseId ? `: ${findCourse(deck, courseId)?.title}` : ""}
        </h1>
        {!finished && total > 0 && (
          <div
            role="progressbar"
            aria-label="Session progress"
            aria-valuemin={0}
            aria-valuemax={queue.length}
            aria-valuenow={index}
            className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          >
            <div
              className="h-full bg-sky-600 transition-[width]"
              style={{ width: `${(index / queue.length) * 100}%` }}
            />
          </div>
        )}
      </div>
      {!finished && total > 0 && (
        <span
          className="text-sm tabular-nums text-slate-600 dark:text-slate-300"
          data-testid="session-position"
        >
          {index + 1} / {queue.length}
        </span>
      )}
      {exam && !finished && (
        <span
          className="inline-flex items-center gap-1 text-sm tabular-nums"
          data-testid="exam-timer"
          aria-label={`${Math.floor(remaining / 60)} minutes ${remaining % 60} seconds left`}
        >
          <Timer aria-hidden className="size-4" />
          {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
        </span>
      )}
    </div>
  );

  if (total === 0) {
    return (
      <section>
        {heading}
        <div className="mt-8 text-center" data-testid="session-empty">
          <h2 className="text-xl font-semibold">Nothing due right now</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            You are up to date. Brush up your weakest concepts or run a course.
          </p>
          <Link
            to={`/${deck.id}/study/brush-up`}
            className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-sky-700 px-4 font-medium text-white"
          >
            Brush up
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section>
      {heading}
      <div className="mt-3">
        {finished || !card ? (
          <SessionSummary
            deck={deck}
            answers={answers}
            exam={exam}
            timeUp={timeUp}
            unanswered={exam ? Math.max(0, queue.length - answers.length) : 0}
            onRestart={onRestart}
          />
        ) : (
          <CardView
            key={`${card.id}/${index}`}
            deck={deck}
            card={card}
            seed={seed}
            exam={exam}
            onDone={onDone}
          />
        )}
      </div>
    </section>
  );
}
