import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import type { Plugin } from "vite-plus";

// `virtual:decks` = the JSON bundle written by `pnpm validate` (packages/schema/generated).
// Production builds ship real decks only; dev and e2e builds include fixture decks (decks/_*).
function decksBundle(mode: string): Plugin {
  const file = fileURLToPath(
    new URL(
      `../../packages/schema/generated/${mode === "production" ? "bundle.json" : "bundle.fixtures.json"}`,
      import.meta.url,
    ),
  );
  return {
    name: "flashcards-decks",
    resolveId: (id) => (id === "virtual:decks" ? "\0virtual:decks" : undefined),
    load(id) {
      if (id !== "\0virtual:decks") {
        return undefined;
      }
      if (!existsSync(file)) {
        throw new Error(`${file} is missing: run \`pnpm validate\` first`);
      }
      this.addWatchFile(file);
      return `export default ${readFileSync(file, "utf8")};`;
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: "/flashcards/",
  plugins: lazyPlugins(() => [decksBundle(mode), react(), tailwindcss()]),
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  test: { include: ["src/**/*.test.{ts,tsx}"] },
}));
