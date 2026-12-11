/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GSI_SRC: string;
  readonly VITE_GOOGLE_CLIENT_ID: string;
  readonly VITE_API_URL: string;
}

declare module "virtual:decks" {
  import type { DeckBundle } from "@flashcards/schema";
  const bundle: DeckBundle;
  export default bundle;
}
