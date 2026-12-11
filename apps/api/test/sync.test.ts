import { SyncResponse } from "@flashcards/schema";
import type { ReviewEvent } from "@flashcards/schema";
import { describe, expect, it } from "vite-plus/test";
import { call, event, newSub, signIn, SPA } from "./helpers.ts";

async function sync(token: string, events: Array<ReviewEvent>, cursor?: string) {
  const r = await call("/sync", { method: "POST", token, body: { events, cursor } });
  expect(r.status, await r.clone().text()).toBe(200);
  return SyncResponse.parse(await r.json());
}

describe("POST /sync", () => {
  it("stores events and returns them, idempotently by id", async () => {
    const { token } = await signIn(newSub());
    const batch = [event({ chosen: ["a", "b"] }), event({ rating: 1, correct: false })];
    const first = await sync(token, batch);
    expect(first.accepted).toEqual(batch.map((e) => e.id));
    expect(first.events).toEqual(batch);
    expect(first.more).toBe(false);

    const again = await sync(token, batch);
    expect(again.accepted).toEqual(batch.map((e) => e.id));
    expect(again.events, "no duplicates after the same batch twice").toEqual(batch);
    expect(again.cursor).toBe(first.cursor);

    const after = await sync(token, [], first.cursor);
    expect(after.events).toEqual([]);
    expect(after.cursor).toBe(first.cursor);
  });

  it("merges two devices of the same player", async () => {
    const sub = newSub();
    const phone = await signIn(sub);
    const laptop = await signIn(sub);
    const p = await sync(phone.token, [event({ cardId: "p1" })]);
    const l = await sync(laptop.token, [event({ cardId: "l1" })]);
    expect(l.events.map((e) => e.cardId)).toEqual(["p1", "l1"]);
    const p2 = await sync(phone.token, [], p.cursor);
    expect(p2.events.map((e) => e.cardId)).toEqual(["l1"]);
  });

  it("keeps players apart", async () => {
    const a = await signIn(newSub());
    const b = await signIn(newSub());
    await sync(a.token, [event()]);
    expect((await sync(b.token, [])).events).toEqual([]);
  });

  it("pages pulls by 500 with a cursor and a more flag", async () => {
    const { token } = await signIn(newSub());
    const all = Array.from({ length: 1100 }, (_, i) => event({ cardId: `c${i}` }));
    for (let i = 0; i < all.length; i += 500) {
      await sync(token, all.slice(i, i + 500), "999999999999999");
    }
    const pages: Array<SyncResponse> = [];
    let cursor: string | undefined;
    do {
      const page = await sync(token, [], cursor);
      pages.push(page);
      cursor = page.cursor;
    } while (pages.at(-1)!.more);
    expect(pages.map((p) => p.events.length)).toEqual([500, 500, 100]);
    expect(pages.map((p) => p.more)).toEqual([true, true, false]);
    expect(pages.flatMap((p) => p.events.map((e) => e.id))).toEqual(all.map((e) => e.id));
  });

  it("does not accept events answered far in the future", async () => {
    const { token } = await signIn(newSub());
    const future = event({ answeredAt: new Date(Date.now() + 3_600_000).toISOString() });
    const ok = event();
    const r = await sync(token, [future, ok]);
    expect(r.accepted).toEqual([ok.id]);
    expect(r.events.map((e) => e.id)).toEqual([ok.id]);
  });

  it("rejects more than 500 events and bodies over 256 KB", async () => {
    const { token } = await signIn(newSub());
    const many = Array.from({ length: 501 }, () => event());
    const r = await call("/sync", { method: "POST", token, body: { events: many } });
    expect(r.status).toBe(400);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(SPA);

    const big = [event({ chosen: ["x".repeat(300 * 1024)] })];
    const r2 = await call("/sync", { method: "POST", token, body: { events: big } });
    expect(r2.status).toBe(413);
    expect(await r2.json()).toEqual({ error: "too_large" });
    expect(r2.headers.get("Access-Control-Allow-Origin")).toBe(SPA);
  });

  it("rejects invalid events and cursors", async () => {
    const { token } = await signIn(newSub());
    const bad = { ...event(), rating: 7 };
    const r = await call("/sync", { method: "POST", token, body: { events: [bad] } });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: "invalid_request" });
    const c = await call("/sync", { method: "POST", token, body: { events: [], cursor: "-1" } });
    expect(c.status).toBe(400);
  });

  it("401s without a session, with CORS headers", async () => {
    const r = await call("/sync", { method: "POST", body: { events: [] } });
    expect(r.status).toBe(401);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(SPA);
    expect(await r.json()).toEqual({ error: "unauthorized", detail: "missing bearer token" });
  });

  it("403s a request from another origin before any work", async () => {
    const { token } = await signIn(newSub());
    const r = await call("/sync", {
      method: "POST",
      token,
      body: { events: [] },
      headers: { Origin: "https://evil.example" },
    });
    expect(r.status).toBe(403);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});

describe("DELETE /me", () => {
  it("erases the player's events and sessions", async () => {
    const sub = newSub();
    const a = await signIn(sub);
    await sync(a.token, [event(), event()]);
    expect((await call("/me", { method: "DELETE", token: a.token })).status).toBe(204);
    expect((await call("/auth/session", { token: a.token })).status).toBe(401);
    const b = await signIn(sub);
    expect((await sync(b.token, [])).events).toEqual([]);
  });
});
