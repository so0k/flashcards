import { ChevronRight } from "lucide-react";
import { decks } from "../../lib/decks.ts";

export function HomePage() {
  return (
    <section aria-labelledby="home-title">
      <h1 id="home-title" className="mt-4 text-2xl font-bold">
        Pick a deck
      </h1>
      <ul className="mt-4 space-y-3" data-testid="deck-list">
        {decks.map((deck) => (
          <li
            key={deck.id}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            style={{ borderLeftColor: deck.accent, borderLeftWidth: 4 }}
          >
            <div className="flex-1">
              <h2 className="font-semibold">{deck.title}</h2>
              <p className="text-sm text-slate-600">{deck.tagline}</p>
              <p className="mt-1 text-xs text-slate-500">
                {deck.cards.length} cards, checked {deck.contentAsOf}
              </p>
            </div>
            <ChevronRight aria-hidden className="size-5 text-slate-400" />
          </li>
        ))}
      </ul>
      {decks.length === 0 && <p className="mt-4 text-slate-600">No decks yet.</p>}
    </section>
  );
}
