import { SessionInfoResponse, SessionResponse } from "@flashcards/schema";
import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vite-plus/test";
import { mintSession, SessionConfigError, verifySession } from "../src/auth/session.ts";
import { call, idToken, newSub, rogueKey, signIn, SPA } from "./helpers.ts";

const postCredential = async (credential: string) =>
  call("/auth/google", { method: "POST", body: { credential } });

describe("POST /auth/google", () => {
  it("verifies a Google ID token and mints a 7-day session", async () => {
    const sub = newSub();
    const r = await postCredential(await idToken({ sub }));
    expect(r.status).toBe(200);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(SPA);
    const session = SessionResponse.parse(await r.json());
    const days = (Date.parse(session.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);

    const info = await call("/auth/session", { token: session.token });
    expect(info.status).toBe(200);
    expect(SessionInfoResponse.parse(await info.json())).toEqual({
      sub,
      expiresAt: session.expiresAt,
    });
  });

  it("accepts the bare accounts.google.com issuer too", async () => {
    const r = await postCredential(await idToken({ sub: newSub(), iss: "accounts.google.com" }));
    expect(r.status).toBe(200);
  });

  it("stores the sub's session only, never the email", async () => {
    const sub = newSub();
    await signIn(sub);
    await runInDurableObject(env.PLAYER.getByName(sub), (_obj, state) => {
      const dump = JSON.stringify(state.storage.sql.exec("SELECT * FROM sessions").toArray());
      expect(dump).not.toContain("@");
      expect(state.storage.sql.exec("SELECT * FROM sessions").toArray()).toHaveLength(1);
    });
  });

  it.each([
    ["wrong audience", { aud: "someone-else.apps.googleusercontent.com" }, {}],
    ["wrong issuer", { iss: "https://evil.example" }, {}],
    ["fake local issuer", { iss: "http://localhost:9090" }, {}],
    ["expired", {}, { expSeconds: -120 }],
    ["no sub", { sub: undefined }, {}],
  ])("rejects a token with %s (401)", async (_name, claims, opts) => {
    const r = await postCredential(await idToken({ sub: newSub(), ...claims }, opts));
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "invalid_credential" });
    expect(r.headers.get("Access-Control-Allow-Origin"), "CORS on errors").toBe(SPA);
  });

  it("rejects a token signed by another key under the published kid", async () => {
    const r = await postCredential(await idToken({ sub: newSub() }, { key: rogueKey }));
    expect(r.status).toBe(401);
  });

  it("rejects garbage and malformed bodies", async () => {
    expect((await postCredential("not.a.jwt")).status).toBe(401);
    expect((await call("/auth/google", { method: "POST", raw: "{" })).status).toBe(400);
    expect((await call("/auth/google", { method: "POST", body: { token: "x" } })).status).toBe(400);
  });

  it("rate limits sign-in per client address", async () => {
    const credential = "x.y.z";
    const statuses: Array<number> = [];
    for (let i = 0; i < 22; i++) {
      const r = await call("/auth/google", {
        method: "POST",
        body: { credential },
        headers: { "CF-Connecting-IP": "198.51.100.7" },
      });
      statuses.push(r.status);
    }
    expect(statuses.slice(0, 20).every((s) => s === 401)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("sessions", () => {
  it("401s without a bearer, with a tampered token and with a token signed by another secret", async () => {
    const { token } = await signIn(newSub());
    const none = await call("/auth/session");
    expect(none.status).toBe(401);
    expect(none.headers.get("WWW-Authenticate")).toContain("Bearer");
    expect(none.headers.get("Access-Control-Allow-Origin")).toBe(SPA);

    const tampered = `${token.slice(0, -4)}AAAA`;
    expect((await call("/auth/session", { token: tampered })).status).toBe(401);

    const other = await mintSession(
      { SESSION_SECRET: "another-secret-that-is-long-enough-000" },
      "1",
    );
    const r = await call("/auth/session", { token: other.token });
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "invalid_token" });
  });

  it("POST /auth/signout revokes only this session", async () => {
    const sub = newSub();
    const phone = await signIn(sub);
    const laptop = await signIn(sub);
    expect((await call("/auth/signout", { method: "POST", token: phone.token })).status).toBe(204);
    const r = await call("/auth/session", { token: phone.token });
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "session_revoked" });
    expect((await call("/auth/session", { token: laptop.token })).status).toBe(200);
  });

  it("DELETE /auth/session revokes this session too", async () => {
    const { token } = await signIn(newSub());
    expect((await call("/auth/session", { method: "DELETE", token })).status).toBe(204);
    expect((await call("/auth/session", { token })).status).toBe(401);
  });

  it("POST /auth/signout-all revokes every device", async () => {
    const sub = newSub();
    const a = await signIn(sub);
    const b = await signIn(sub);
    expect((await call("/auth/signout-all", { method: "POST", token: a.token })).status).toBe(204);
    expect((await call("/auth/session", { token: a.token })).status).toBe(401);
    expect((await call("/auth/session", { token: b.token })).status).toBe(401);
    expect(
      (await call("/sync", { method: "POST", token: b.token, body: { events: [] } })).status,
    ).toBe(401);
    // A fresh sign-in still works afterwards.
    const c = await signIn(sub);
    expect((await call("/auth/session", { token: c.token })).status).toBe(200);
  });

  it("keeps at most 20 active sessions per player", async () => {
    const sub = newSub();
    const first = await signIn(sub);
    for (let i = 0; i < 20; i++) {
      await signIn(sub);
    }
    expect((await call("/auth/session", { token: first.token })).status).toBe(401);
  });

  it("refuses to mint or verify without a long enough SESSION_SECRET", async () => {
    await expect(mintSession({ SESSION_SECRET: undefined }, "1")).rejects.toThrow(
      SessionConfigError,
    );
    await expect(verifySession({ SESSION_SECRET: "short" }, "x")).rejects.toThrow(
      SessionConfigError,
    );
  });

  it("rate limits authenticated calls per player", async () => {
    const { token } = await signIn(newSub());
    let last = 0;
    for (let i = 0; i < 61; i++) {
      last = (await call("/auth/session", { token })).status;
    }
    expect(last).toBe(429);
  });
});
