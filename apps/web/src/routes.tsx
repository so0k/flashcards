import { createBrowserRouter } from "react-router";
import { AppShell } from "./components/AppShell.tsx";
import { HomePage } from "./features/home/HomePage.tsx";
import { NotFoundPage } from "./features/NotFoundPage.tsx";

// URLs: /flashcards/ (home), /flashcards/<deck-id>, /flashcards/<deck-id>/study/<mode>,
// /flashcards/progress, /flashcards/about. Secondary routes are lazy chunks.
// GitHub Pages serves 404.html (a copy of index.html) for deep links, so any path boots the SPA.
export const router = createBrowserRouter(
  [
    {
      element: <AppShell />,
      children: [
        { index: true, element: <HomePage /> },
        {
          path: "about",
          lazy: async () => ({
            Component: (await import("./features/about/AboutPage.tsx")).AboutPage,
          }),
        },
        {
          path: "progress",
          lazy: async () => ({
            Component: (await import("./features/progress/ProgressPage.tsx")).ProgressPage,
          }),
        },
        {
          path: ":deckId",
          lazy: async () => ({
            Component: (await import("./features/deck/DeckPage.tsx")).DeckPage,
          }),
        },
        {
          path: ":deckId/study/:mode",
          lazy: async () => ({
            Component: (await import("./features/study/StudyPage.tsx")).StudyPage,
          }),
        },
        { path: "*", element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") },
);
