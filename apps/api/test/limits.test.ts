import { describe, expect, it } from "vite-plus/test";
import { limitKey } from "../src/limits.ts";

const local = new URL("http://localhost:8787/auth/google");
const deployed = new URL("https://flashcards-api.example.workers.dev/auth/google");

describe("limitKey", () => {
  it("keeps the plain key unless the e2e spread is set with the fake IdP on loopback", () => {
    expect(limitKey({}, local, "ip:1")).toBe("ip:1");
    expect(limitKey({ RATE_LIMIT_SPREAD: "4" }, local, "ip:1"), "no ALLOW_FAKE_IDP").toBe("ip:1");
    expect(
      limitKey({ RATE_LIMIT_SPREAD: "4", ALLOW_FAKE_IDP: "1" }, deployed, "ip:1"),
      "deployed host",
    ).toBe("ip:1");
  });

  it("spreads one key over N buckets in local e2e", () => {
    const env = { RATE_LIMIT_SPREAD: "3", ALLOW_FAKE_IDP: "1" };
    const keys = new Set(Array.from({ length: 6 }, () => limitKey(env, local, "ip:1")));
    expect([...keys].sort()).toEqual(["ip:1#0", "ip:1#1", "ip:1#2"]);
  });
});
