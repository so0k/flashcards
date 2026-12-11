import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

// Root config: `vp check` reads only these fmt/lint blocks (per-package rules go in lint.overrides).
const ignored = [
  "iac/**",
  "decks/**",
  "**/generated/**",
  "playwright-report/**",
  "test-results/**",
];

export default defineConfig({
  fmt: {
    ignorePatterns: ignored,
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [...cloudflare.ignorePatterns, ...ignored],
    options: { typeCheck: true },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "no-console": "off",
      "typescript/no-non-null-assertion": "off",
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    overrides: [
      {
        files: ["apps/web/src/**/*.{ts,tsx}"],
        plugins: ["react"],
        rules: {
          "react/rules-of-hooks": "error",
          "react/exhaustive-deps": "error",
          "react/only-export-components": ["warn", { allowConstantExport: true }],
        },
      },
    ],
  },
});
