import { Layers } from "lucide-react";
import { Link, Outlet } from "react-router";

export function AppShell() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-slate-50 text-slate-900">
      <header className="flex items-center gap-2 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <Layers aria-hidden className="size-5 text-sky-600" />
          Flashcards
        </Link>
      </header>
      <main className="flex-1 px-4 pb-8">
        <Outlet />
      </main>
    </div>
  );
}
