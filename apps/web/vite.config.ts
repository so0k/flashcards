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

/**
 * Build-only strict CSP <meta>, derived from the build env so the e2e build allows the fake IdP
 * and the local API. GIS needs: script (client), frame + connect (/gsi/), style (/gsi/style).
 */
export function cspFor(env: Record<string, string | undefined>): string {
  const gsi = new URL(env.VITE_GSI_SRC ?? "https://accounts.google.com/gsi/client");
  const gsiBase = new URL(".", gsi).href;
  const api = new URL(env.VITE_API_URL ?? "https://invalid.example").origin;
  return [
    "default-src 'self'",
    `script-src 'self' ${gsi.href}`,
    `style-src 'self' ${gsiBase}style`,
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${api} ${gsiBase}`,
    `frame-src ${gsiBase}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function csp(): Plugin {
  let env: Record<string, string | undefined> = {};
  return {
    name: "flashcards-csp",
    apply: "build",
    configResolved(c) {
      env = c.env;
    },
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: cspFor(env) },
        injectTo: "head-prepend",
      },
    ],
  };
}

export default defineConfig(({ mode }) => ({
  base: "/flashcards/",
  plugins: lazyPlugins(() => [decksBundle(mode), csp(), react(), tailwindcss()]),
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  test: { include: ["src/**/*.test.{ts,tsx}"] },
}));
