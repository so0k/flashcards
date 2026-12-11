import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

// The web tests import the deck bundle that `pnpm validate` writes, so on a fresh checkout
// (no packages/schema/generated yet) the gate must validate before it tests.
describe("pnpm ready", () => {
  it("runs validate before the tests and the build", () => {
    const root = z
      .object({ scripts: z.object({ ready: z.string() }) })
      .parse(JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8")));
    const steps = root.scripts.ready.split("&&").map((s) => s.trim());
    const at = (step: string) => steps.indexOf(step);
    expect(at("pnpm validate"), "validate is a step").toBeGreaterThan(-1);
    expect(at("pnpm validate"), "validate before tests").toBeLessThan(at("vp run -r test"));
    expect(at("vp run -r test"), "tests before the build").toBeLessThan(at("vp run -r build"));
  });
});
