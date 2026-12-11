import { ExternalLink } from "lucide-react";
import { Link } from "react-router";
import { MasteryBar } from "../../components/MasteryBar.tsx";
import { useProgress } from "../../lib/app.ts";
import { decks, findDeck } from "../../lib/decks.ts";
import { useNow } from "../../lib/hooks.ts";
import { conceptScores, findCourse, findSection, humanize } from "../../lib/queue.ts";
import type { ConceptScore } from "../../lib/queue.ts";
import { rehearsals } from "../../lib/rehearsals.ts";
import type { Rehearsal } from "../../lib/rehearsals.ts";

function AccuracyChart({ items }: { items: ReadonlyArray<Rehearsal> }) {
  const pts = [...items].reverse().slice(-20);
  if (pts.length < 2) {
    return null;
  }
  const w = 300;
  const h = 80;
  const step = w / (pts.length - 1);
  const path = pts
    .map(
      (r, i) =>
        `${i ? "L" : "M"}${(i * step).toFixed(1)},${(h - (r.correct / r.answers) * h).toFixed(1)}`,
    )
    .join(" ");
  const last = pts.at(-1)!;
  return (
    <svg
      viewBox={`-4 -4 ${w + 8} ${h + 8}`}
      role="img"
      aria-label={`Accuracy over your last ${pts.length} rehearsals, latest ${Math.round((last.correct / last.answers) * 100)}%`}
      className="mt-2 h-24 w-full text-sky-700 dark:text-sky-300"
      preserveAspectRatio="none"
    >
      <line
        x1={0}
        x2={w}
        y1={h / 2}
        y2={h / 2}
        className="stroke-slate-300 dark:stroke-slate-700"
        strokeDasharray="4 4"
      />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function ProgressPage() {
  const snap = useProgress();
  const now = useNow();
  if (snap.status !== "ready" || !snap.scheduler) {
    return <p className="mt-8 text-center text-slate-600">Loading your progress</p>;
  }
  const s = snap.scheduler;
  const history = rehearsals(snap.events);
  return (
    <article aria-labelledby="progress-title">
      <h1 id="progress-title" className="mt-4 text-2xl font-bold">
        Your progress
      </h1>
      {!snap.persistent && (
        <p className="mt-2 rounded-lg bg-amber-100 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          This browser does not allow local storage here, so progress is lost on reload.
        </p>
      )}
      {decks.map((deck) => {
        const scores = conceptScores(s, deck, snap.progress, now).filter((c) => c.seen > 0);
        const at = (level: ConceptScore["level"]) => scores.filter((c) => c.level === level);
        const weak = at("brush-up").sort((a, b) => b.brushUp - a.brushUp || a.score - b.score);
        const learning = at("learning").sort((a, b) => b.score - a.score);
        const well = at("know-well").sort((a, b) => b.score - a.score);
        return (
          <section key={deck.id} className="mt-6" aria-label={deck.title}>
            <h2 className="text-lg font-semibold">
              <Link to={`/${deck.id}`} className="underline-offset-2 hover:underline">
                {deck.title}
              </Link>
            </h2>
            {scores.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">Not started yet.</p>
            ) : (
              <div className="mt-2 grid gap-4 sm:grid-cols-3">
                <div data-testid={`progress-brush-up-${deck.id}`}>
                  <h3 className="font-medium">Brush up ({weak.length})</h3>
                  <ul className="mt-1 space-y-2">
                    {weak.map((c) => {
                      const course = findCourse(deck, c.course);
                      const section = findSection(course, c.section);
                      return (
                        <li key={c.concept}>
                          <span className="text-sm">{humanize(c.concept)}</span>
                          <MasteryBar value={c.score} label={`${humanize(c.concept)} mastery`} />
                          {course && (
                            <a
                              href={course.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-11 items-center gap-1 text-xs text-sky-700 underline dark:text-sky-300"
                            >
                              {section?.title ?? course.title}
                              <ExternalLink aria-hidden className="size-3" />
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div data-testid={`progress-learning-${deck.id}`}>
                  <h3 className="font-medium">Learning ({learning.length})</h3>
                  <ul className="mt-1 space-y-2">
                    {learning.map((c) => (
                      <li key={c.concept}>
                        <span className="text-sm">{humanize(c.concept)}</span>
                        <MasteryBar value={c.score} label={`${humanize(c.concept)} mastery`} />
                      </li>
                    ))}
                  </ul>
                </div>
                <div data-testid={`progress-know-well-${deck.id}`}>
                  <h3 className="font-medium">Know well ({well.length})</h3>
                  <ul className="mt-1 space-y-2">
                    {well.map((c) => (
                      <li key={c.concept}>
                        <span className="text-sm">{humanize(c.concept)}</span>
                        <MasteryBar value={c.score} label={`${humanize(c.concept)} mastery`} />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>
        );
      })}

      <section className="mt-8" aria-labelledby="rehearsals-title">
        <h2 id="rehearsals-title" className="text-lg font-semibold">
          Rehearsals
        </h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">No sessions yet.</p>
        ) : (
          <>
            <AccuracyChart items={history} />
            <ul
              className="mt-2 divide-y divide-slate-200 dark:divide-slate-800"
              data-testid="rehearsal-list"
            >
              {history.map((r) => (
                <li
                  key={`${r.deck}/${r.start.toISOString()}`}
                  className="flex items-center gap-3 py-2 text-sm"
                >
                  <span className="flex-1">
                    <span className="block font-medium">{findDeck(r.deck)?.title ?? r.deck}</span>
                    <time
                      dateTime={r.start.toISOString()}
                      className="text-slate-600 dark:text-slate-400"
                    >
                      {r.start.toLocaleString(undefined, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </span>
                  <span className="tabular-nums">
                    {r.correct}/{r.answers} ({Math.round((r.correct / r.answers) * 100)}%)
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </article>
  );
}
