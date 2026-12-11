import { createBrowserRouter } from "react-router";
import { AppShell } from "./components/AppShell.tsx";
import { HomePage } from "./features/home/HomePage.tsx";
import { NotFoundPage } from "./features/NotFoundPage.tsx";

// URLs: /flashcards/ (home), /flashcards/<deck-id>/... (deck routes, still to build).
// GitHub Pages serves 404.html (a copy of index.html) for deep links, so any path boots the SPA.
export const router = createBrowserRouter(
  [
    {
      element: <AppShell />,
      children: [
        { index: true, element: <HomePage /> },
        { path: "*", element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") },
);
