import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

// Tests run the Worker and the Player Durable Object in workerd (Miniflare). No network.
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Hermetic: a local .dev.vars must not switch the fake IdP on in tests.
        bindings: { ALLOW_FAKE_IDP: "" },
      },
    }),
  ],
  test: { include: ["test/**/*.test.ts"] },
});
