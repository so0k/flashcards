import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { DeckIcon } from "../../components/DeckIcon.tsx";
import { MasteryBar } from "../../components/MasteryBar.tsx";
import { useProgress } from "../../lib/app.ts";
import { decks } from "../../lib/decks.ts";
import { useNow } from "../../lib/hooks.ts";
import { dueQueue, mastery } from "../../lib/queue.ts";
import { AccountPanel } from "../account/AccountPanel.tsx";

export function HomePage() {
  const snap = useProgress();
  const now = useNow();
  return (
    <section aria-labelledby="home-title">
      <h1 id="home-title" className="mt-4 text-2xl font-bold">
        Pick a deck
      </h1>
      <ul className="mt-4 space-y-3" data-testid="deck-list">
        {decks.map((deck) => {
          const ready = snap.status === "ready" && snap.scheduler;
          const due = ready ? dueQueue(deck, snap.progress, now).length : undefined;
          const known = ready ? mastery(snap.scheduler!, deck, snap.progress, now) : 0;
          return (
            <li key={deck.id}>
              <Link
                to={`/${deck.id}`}
                data-testid={`deck-tile-${deck.id}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                style={{ borderLeftColor: deck.accent, borderLeftWidth: 4 }}
              >
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-white"
                  style={{ backgroundColor: deck.accent }}
                >
                  <DeckIcon name={deck.icon} className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">{deck.title}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{deck.tagline}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {deck.cards.length} cards
                    {due !== undefined && (
                      <>
                        , <span data-testid={`due-count-${deck.id}`}>{due}</span> due today
                      </>
                    )}
                    . Content as of {deck.contentAsOf}.
                  </p>
                  <div className="mt-2">
                    <MasteryBar
                      value={known}
                      label={`${deck.title} mastery`}
                      accent={deck.accent}
                    />
                  </div>
                </div>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-400" />
              </Link>
            </li>
          );
        })}
      </ul>
      {decks.length === 0 && <p className="mt-4 text-slate-600">No decks yet.</p>}
      <AccountPanel />
    </section>
  );
}
