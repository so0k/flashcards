import { randomBytes } from "node:crypto";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

// Tests run the Worker and the Player Durable Object in workerd (Miniflare). No network.
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Hermetic: a local .dev.vars must not switch the fake IdP on in tests.
        // A per-run SESSION_SECRET; production sets it with `wrangler secret put`.
        bindings: {
          ALLOW_FAKE_IDP: "",
          SESSION_SECRET: randomBytes(32).toString("hex"),
        },
      },
    }),
  ],
  test: { include: ["test/**/*.test.ts"] },
});
