import type { BundledDeck } from "@flashcards/schema";
import bundle from "virtual:decks";

/** All decks shipped in this build (validated at build time by `pnpm validate`). */
export const decks: ReadonlyArray<BundledDeck> = bundle.decks;

export const findDeck = (id: string) => decks.find((d) => d.id === id);
