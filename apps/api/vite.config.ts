import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

// Tests run the Worker and the Player Durable Object in workerd (Miniflare). No network.
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Hermetic: a local .dev.vars must not switch the fake IdP on in tests.
        // SESSION_SECRET: a test-only value; production sets it with `wrangler secret put`.
        bindings: {
          ALLOW_FAKE_IDP: "",
          SESSION_SECRET: "test-only-session-secret-0123456789abcdef",
        },
      },
    }),
  ],
  test: { include: ["test/**/*.test.ts"] },
});
