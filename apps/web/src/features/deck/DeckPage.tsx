import { CalendarCheck, ExternalLink, GraduationCap, Play, Target, Timer } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { DeckIcon } from "../../components/DeckIcon.tsx";
import { MasteryBar } from "../../components/MasteryBar.tsx";
import { useProgress } from "../../lib/app.ts";
import { findDeck } from "../../lib/decks.ts";
import { useNow } from "../../lib/hooks.ts";
import {
  BRUSH_UP_CONCEPTS,
  conceptScores,
  dueQueue,
  EXAM_SIZE,
  humanize,
  mastery,
} from "../../lib/queue.ts";
import { NotFoundPage } from "../NotFoundPage.tsx";

function ModeLink({
  to,
  icon,
  title,
  detail,
  testId,
}: {
  to: string;
  icon: ReactNode;
  title: string;
  detail: string;
  testId: string;
}) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className="flex min-h-16 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
    >
      <span className="text-sky-700 dark:text-sky-300">{icon}</span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-slate-600 dark:text-slate-400">{detail}</span>
      </span>
    </Link>
  );
}

export function DeckPage() {
  const { deckId = "" } = useParams();
  const deck = findDeck(deckId);
  const snap = useProgress();
  const now = useNow();
  if (!deck) {
    return <NotFoundPage />;
  }
  const s = snap.scheduler;
  const due = s ? dueQueue(deck, snap.progress, now).length : undefined;
  return (
    <article aria-labelledby="deck-title">
      <header className="mt-4 flex items-start gap-3">
        <span
          className="grid size-12 shrink-0 place-items-center rounded-xl text-white"
          style={{ backgroundColor: deck.accent }}
        >
          <DeckIcon name={deck.icon} className="size-7" />
        </span>
        <div>
          <h1 id="deck-title" className="text-2xl font-bold">
            {deck.title}
          </h1>
          <p className="text-slate-600 dark:text-slate-300">{deck.tagline}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {deck.cards.length} cards. Content as of {deck.contentAsOf}, best effort.
          </p>
        </div>
      </header>

      <h2 className="mt-6 text-lg font-semibold">Study</h2>
      <div className="mt-2 grid gap-2">
        <ModeLink
          to="study/due"
          testId="mode-due"
          icon={<CalendarCheck aria-hidden className="size-6" />}
          title="Due today"
          detail={
            due === undefined
              ? "Your review queue, with up to 20 new cards a day"
              : `${due} card${due === 1 ? "" : "s"}: reviews first, then new cards in course order`
          }
        />
        <ModeLink
          to="study/brush-up"
          testId="mode-brush-up"
          icon={<Target aria-hidden className="size-6" />}
          title="Brush up"
          detail={`Your ${BRUSH_UP_CONCEPTS} weakest concepts`}
        />
        <ModeLink
          to="study/exam"
          testId="mode-exam"
          icon={<Timer aria-hidden className="size-6" />}
          title="Exam drill"
          detail={`${EXAM_SIZE} timed scenario questions, explanations at the end`}
        />
      </div>

      <h2 className="mt-6 text-lg font-semibold">Courses</h2>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Every card points to the course section with the full explanation. Take the free courses on
        AWS Skill Builder for the whole story.
      </p>
      <ol className="mt-2 space-y-3">
        {deck.courseList.map((course) => {
          const cards = deck.cards.filter((c) => c.course === course.id);
          const concepts = s ? conceptScores(s, deck, snap.progress, now, cards) : [];
          return (
            <li
              key={course.id}
              data-testid={`course-${course.id}`}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="font-semibold">{course.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {course.level ? `${course.level}, ` : ""}
                {cards.length} cards, {course.sections.length} sections
              </p>
              <div className="mt-2">
                <MasteryBar
                  value={s ? mastery(s, deck, snap.progress, now, cards) : 0}
                  label={`${course.title} mastery`}
                  accent={deck.accent}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to={`study/course?course=${course.id}`}
                  data-testid={`run-course-${course.id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-sky-700 px-3 text-sm font-medium text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-700"
                >
                  <Play aria-hidden className="size-4" /> Course run
                </Link>
                <a
                  href={course.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700"
                >
                  <GraduationCap aria-hidden className="size-4" /> Open in Skill Builder
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              </div>
              <details className="mt-3">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">
                  Sections and concepts
                </summary>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
                  {course.sections.map((section) => (
                    <li key={section.id}>{section.title}</li>
                  ))}
                </ol>
                <ul className="mt-3 space-y-2">
                  {concepts.map((c) => (
                    <li key={c.concept}>
                      <span className="text-sm">{humanize(c.concept)}</span>
                      <MasteryBar value={c.score} label={`${humanize(c.concept)} mastery`} />
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ol>

      {deck.further && deck.further.length > 0 && (
        <>
          <h2 className="mt-6 text-lg font-semibold">Further reading</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            The service moves fast. Check these for what changed since {deck.contentAsOf}.
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {deck.further.map((l) => (
              <li key={l.url}>
                <a
                  className="text-sky-700 underline dark:text-sky-300"
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {l.title}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
