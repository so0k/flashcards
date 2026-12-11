import { SyncRequest } from "@flashcards/schema";
import type { ReviewEvent } from "@flashcards/schema";
import { describe, expect, it } from "vite-plus/test";
import { ApiError, createApi, NetworkError, syncOnce } from "./api.ts";
import { ProgressStore } from "./progress.ts";
import { memoryEventStore } from "./store.ts";
import { ev } from "./testing.ts";

/** A fake Worker: an append-only log, cursor = number of events seen, pages of `page`. */
function fakeServer(page = 2) {
  const log: Array<ReviewEvent> = [];
  const requests: Array<SyncRequest> = [];
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname !== "/sync") {
      return new Response(null, { status: 404 });
    }
    if (new Headers(init?.headers).get("authorization") !== "Bearer t0k") {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
    }
    const body = SyncRequest.parse(JSON.parse(String(init?.body)));
    requests.push(body);
    for (const e of body.events) {
      if (!log.some((x) => x.id === e.id)) {
        log.push(e);
      }
    }
    const from = Number(body.cursor ?? 0);
    const events = log.slice(from, from + page);
    const cursor = String(from + events.length);
    return Response.json({
      accepted: body.events.map((e) => e.id),
      events,
      cursor,
      more: from + events.length < log.length,
    });
  };
  return { log, requests, api: createApi("http://api.test", fetchImpl) };
}

async function device(events: Array<ReviewEvent>) {
  const store = new ProgressStore(memoryEventStore());
  await store.load();
  for (const e of events) {
    await store.record(e);
  }
  return store;
}

const ids = (s: ProgressStore) => s.getSnapshot().events.map((e) => e.id);

describe("syncOnce", () => {
  it("pushes local events, pulls the other device's and converges", async () => {
    const server = fakeServer();
    const phone = await device([
      ev({ cardId: "a", answeredAt: "2026-01-01T10:00:00Z" }),
      ev({ cardId: "b", answeredAt: "2026-01-01T10:01:00Z" }),
      ev({ cardId: "c", answeredAt: "2026-01-01T10:02:00Z" }),
    ]);
    const laptop = await device([
      ev({ cardId: "a", answeredAt: "2026-01-02T10:00:00Z", rating: 1 }),
    ]);

    const p1 = await syncOnce(server.api, "t0k", phone, undefined);
    expect(phone.getSnapshot().unsynced).toBe(0);
    const l1 = await syncOnce(server.api, "t0k", laptop, undefined);
    expect(l1.pulled).toBe(4);
    const p2 = await syncOnce(server.api, "t0k", phone, p1.cursor);
    expect(p2.pulled).toBe(1);

    expect(ids(phone)).toEqual(ids(laptop));
    expect(phone.getSnapshot().progress.get("t/a")!.reviews).toBe(2);
    expect(server.requests.every((r) => r.events.length <= 500)).toBe(true);
  });

  it("surfaces 401 and network failures as typed errors", async () => {
    const server = fakeServer();
    const phone = await device([ev({ cardId: "a", answeredAt: "2026-01-01T10:00:00Z" })]);
    await expect(syncOnce(server.api, "wrong", phone, undefined)).rejects.toBeInstanceOf(ApiError);
    const down = createApi("http://api.test", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(syncOnce(down, "t0k", phone, undefined)).rejects.toBeInstanceOf(NetworkError);
    expect(phone.getSnapshot().unsynced, "failed sync keeps events queued").toBe(1);
  });
});
