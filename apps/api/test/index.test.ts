import { env, runInDurableObject, SELF } from "cloudflare:test";
import { describe, expect, it } from "vite-plus/test";

const SPA = "https://so0k.github.io";

describe("worker", () => {
  it("GET /health answers with CORS for the SPA origin", async () => {
    const r = await SELF.fetch("https://api.test/health", { headers: { Origin: SPA } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(SPA);
  });

  it("gives no CORS grant to other origins", async () => {
    const r = await SELF.fetch("https://api.test/health", {
      headers: { Origin: "https://evil.example" },
    });
    expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const pre = await SELF.fetch("https://api.test/sync", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    });
    expect(pre.status).toBe(403);
  });

  it("answers the SPA preflight", async () => {
    const r = await SELF.fetch("https://api.test/sync", {
      method: "OPTIONS",
      headers: {
        Origin: SPA,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization",
      },
    });
    expect(r.status).toBe(204);
    expect(r.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
  });

  it("404s unknown paths as JSON", async () => {
    const r = await SELF.fetch("https://api.test/nope", { headers: { Origin: SPA } });
    expect(r.status).toBe(404);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(SPA);
  });

  it("migrates the Player SQLite schema", async () => {
    const stub = env.PLAYER.getByName("100000000000000000001");
    expect(await stub.schemaVersion()).toBe(2);
    await runInDurableObject(stub, (_obj, state) => {
      expect(
        state.storage.sql
          .exec("SELECT name FROM sqlite_master WHERE name IN ('meta', 'sessions', 'events')")
          .toArray(),
      ).toHaveLength(3);
    });
  });
});
