import { ChartNoAxesColumn, Info, Layers } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { config } from "../lib/config.ts";
import { SyncBadge } from "./SyncBadge.tsx";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-sm ${
    isActive
      ? "font-semibold text-sky-700 dark:text-sky-300"
      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
  }`;

export function AppShell() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:p-2 dark:focus:bg-slate-900"
      >
        Skip to content
      </a>
      <header className="flex items-center gap-1 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1">
        <Link to="/" className="mr-auto flex min-h-11 items-center gap-2 font-semibold">
          <Layers aria-hidden className="size-5 text-sky-600 dark:text-sky-400" />
          Flashcards
        </Link>
        <SyncBadge />
        <nav aria-label="Main" className="flex">
          <NavLink to="/progress" className={navClass}>
            <ChartNoAxesColumn aria-hidden className="size-5" />
            <span className="sr-only sm:not-sr-only">Progress</span>
          </NavLink>
          <NavLink to="/about" className={navClass}>
            <Info aria-hidden className="size-5" />
            <span className="sr-only sm:not-sr-only">About</span>
          </NavLink>
        </nav>
      </header>
      <main id="main" className="flex-1 px-4 pb-8">
        <Outlet />
      </main>
      <footer className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs text-slate-600 dark:text-slate-400">
        <p>
          Not affiliated with AWS. Cards are dated and best effort: spot something out of date?{" "}
          <a className="underline" href={config.repoUrl}>
            Corrections welcome as pull requests
          </a>
          .{" "}
          <Link className="underline" to="/about">
            About and privacy
          </Link>
        </p>
      </footer>
    </div>
  );
}
