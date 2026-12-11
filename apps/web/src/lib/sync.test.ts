import type { ReviewEvent } from "@flashcards/schema";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ApiError } from "./api.ts";
import type { Api } from "./api.ts";
import { ProgressStore } from "./progress.ts";
import { readDevice } from "./session.ts";
import { memoryEventStore } from "./store.ts";
import type { EventStore } from "./store.ts";
import { createSyncController } from "./sync.ts";
import { ev } from "./testing.ts";

/** A fake Worker with one event log per `sub`; the credential is the sub. */
function fakeServer() {
  const logs = new Map<string, Array<ReviewEvent>>();
  const tokens = new Map<string, string>();
  const revoked = new Set<string>();
  const subOf = (token: string) => {
    const sub = tokens.get(token);
    if (!sub || revoked.has(token)) {
      throw new ApiError(401, "revoked", "session_revoked");
    }
    return sub;
  };
  const log = (sub: string) => logs.get(sub) ?? logs.set(sub, []).get(sub)!;
  let n = 0;
  const api: Api = {
    authGoogle: async (credential) => {
      const token = `tok-${credential}-${++n}`;
      tokens.set(token, credential);
      return { token, expiresAt: new Date(Date.now() + 864e5).toISOString() };
    },
    sessionInfo: async (token) => ({ sub: subOf(token), expiresAt: new Date().toISOString() }),
    sync: async (token, body) => {
      const events = log(subOf(token));
      for (const e of body.events) {
        if (!events.some((x) => x.id === e.id)) {
          events.push(e);
        }
      }
      const from = Number(body.cursor ?? 0);
      return {
        accepted: body.events.map((e) => e.id),
        events: events.slice(from),
        cursor: String(events.length),
        more: false,
      };
    },
    signOut: async (token) => {
      revoked.add(token);
    },
    signOutAll: async (token) => {
      const sub = subOf(token);
      for (const [t, s] of tokens) {
        if (s === sub) {
          revoked.add(t);
        }
      }
    },
    deleteMe: async (token) => {
      logs.delete(subOf(token));
    },
  };
  return {
    api,
    ids: (sub: string) => log(sub).map((e) => e.id),
    revokeAll: () => tokens.forEach((_, t) => revoked.add(t)),
  };
}

/** One browser profile: a device log, per-account logs and localStorage. */
function device(server: ReturnType<typeof fakeServer>) {
  const stores = new Map<string, EventStore>();
  const store = (key: string) => stores.get(key) ?? stores.set(key, memoryEventStore()).get(key)!;
  const progress = new ProgressStore(store("device"));
  const sync = createSyncController(server.api, progress, {
    device: () => store("device"),
    account: (sub) => store(sub),
  });
  const ids = () => progress.getSnapshot().events.map((e) => e.id);
  return { progress, sync, ids };
}

function fakeLocalStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const t = (min: number) => new Date(Date.UTC(2026, 0, 1, 10, min)).toISOString();

describe("sync on a shared device", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", fakeLocalStorage());
  });

  it("never pushes one account's progress to the next account that signs in", async () => {
    const server = fakeServer();
    const phone = device(server);
    await phone.progress.load();
    const a1 = ev({ cardId: "a", answeredAt: t(1) });
    const a2 = ev({ cardId: "b", answeredAt: t(2) });
    await phone.progress.record(a1);
    await phone.progress.record(a2);

    await phone.sync.signIn("alice");
    expect(phone.sync.getStatus().askMerge, "local-only progress: ask first").toBe(true);
    expect(server.ids("alice"), "nothing pushed before the answer").toEqual([]);
    await phone.sync.answerMerge(true);
    await phone.sync.syncNow();
    expect(server.ids("alice").sort(), "added to alice").toEqual([a1.id, a2.id].sort());
    expect(readDevice().owner, "the device log now belongs to alice").toBe("alice");

    await phone.sync.signOut({ keep: true });
    expect(phone.ids(), "kept on the device").toHaveLength(2);

    await phone.sync.signIn("bob");
    expect(phone.sync.getStatus().askMerge, "another account is not asked").toBe(false);
    await phone.sync.syncNow();
    expect(phone.ids(), "bob does not see alice's progress").toEqual([]);
    const b1 = ev({ cardId: "a", answeredAt: t(3) });
    await phone.progress.record(b1);
    await phone.sync.syncNow();
    expect(server.ids("bob"), "only bob's answer on bob's account").toEqual([b1.id]);
    expect(server.ids("alice"), "alice's account untouched").toHaveLength(2);

    await phone.sync.signOut({ keep: true });
    expect(phone.ids().sort(), "signed out: alice's kept progress").toEqual([a1.id, a2.id].sort());
    await phone.sync.signIn("bob");
    await phone.sync.syncNow();
    expect(phone.ids(), "bob's own log is back").toEqual([b1.id]);
  });

  it("keeps local progress aside when declined and does not ask the same account again", async () => {
    const server = fakeServer();
    // Another device already synced one answer to alice (localStorage is per test, so via the API).
    const remote = ev({ cardId: "r", answeredAt: t(1) });
    const other = await server.api.authGoogle("alice");
    await server.api.sync(other.token, { events: [remote] });

    const phone = device(server);
    await phone.progress.load();
    const local = ev({ cardId: "l", answeredAt: t(2) });
    await phone.progress.record(local);
    await phone.sync.signIn("alice");
    await phone.sync.answerMerge(false);
    await phone.sync.syncNow();
    expect(phone.ids(), "starts from the account's events").toEqual([remote.id]);
    expect(server.ids("alice"), "local answer not pushed").toEqual([remote.id]);

    await phone.sync.signOut({ keep: true });
    expect(phone.ids(), "signed out: the local-only log").toEqual([local.id]);
    await phone.sync.signIn("alice");
    expect(phone.sync.getStatus().askMerge, "asked once").toBe(false);
  });

  it("removes the account's progress on sign-out when asked to", async () => {
    const server = fakeServer();
    const phone = device(server);
    await phone.progress.load();
    await phone.sync.signIn("alice");
    await phone.progress.record(ev({ cardId: "a", answeredAt: t(1) }));
    await phone.sync.syncNow();
    await phone.sync.signOut({ keep: false });
    expect(phone.ids(), "erased from the device").toEqual([]);
    expect(readDevice().owner, "local-only again").toBeUndefined();
    expect(server.ids("alice"), "the server copy stays").toHaveLength(1);
  });

  it("signs out on a revoked session and keeps local progress", async () => {
    const server = fakeServer();
    const phone = device(server);
    await phone.progress.load();
    await phone.sync.signIn("alice");
    await phone.progress.record(ev({ cardId: "a", answeredAt: t(1) }));
    await phone.sync.syncNow();
    server.revokeAll();
    await phone.progress.record(ev({ cardId: "b", answeredAt: t(2) }));
    await phone.sync.syncNow();
    const status = phone.sync.getStatus();
    expect(status.signedIn, "signed out").toBe(false);
    expect(status.message, "explains why").toMatch(/session ended/i);
    expect(phone.ids(), "local progress kept").toHaveLength(2);
  });
});
