// `pnpm e2e [playwright args]`: fresh state, e2e build of the SPA, then Playwright
// (which starts fake Google, wrangler dev and vite preview; see playwright.config.ts).
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { PERSIST_DIR, SPA_BUILD_ENV } from "../e2e/stack.mjs";

for (const dir of [PERSIST_DIR, "e2e/.auth", "test-results"]) {
  rmSync(dir, { recursive: true, force: true });
}
mkdirSync("e2e/.auth", { recursive: true });

const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
};
run("pnpm", ["--filter", "web", "run", "build:e2e"], SPA_BUILD_ENV);
run("pnpm", ["exec", "playwright", "test", ...process.argv.slice(2)]);
