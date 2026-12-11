// One Durable Object per player, addressed by `env.PLAYER.getByName(sub)` where `sub` comes only
// from a verified token. Holds the player's sessions and review-event log (SQLite). No emails.
import { DurableObject } from "cloudflare:workers";
import { MAX_SYNC_EVENTS, ReviewEvent } from "@flashcards/schema";
import type { SyncResponse } from "@flashcards/schema";
import type { Env } from "../env.ts";

const SCHEMA_VERSION = 2;
/** Oldest active sessions beyond this many are revoked when a new one is created. */
export const MAX_ACTIVE_SESSIONS = 20;
/** Events whose answeredAt is further ahead of the server clock are not accepted (retry later). */
export const MAX_CLOCK_SKEW_MS = 10 * 60_000;
/** Lifetime cap on stored events per player; a guard against abuse, far above real play. */
export const MAX_EVENTS_PER_PLAYER = 500_000;

/** Result of an authenticated call: `unauthorized` when the sid is unknown, revoked or expired. */
export type Authed<T> = { ok: true; value: T } | { ok: false; reason: "unauthorized" | "quota" };

interface EventRow extends Record<string, SqlStorageValue> {
  seq: number;
  id: string;
  deck: string;
  card_id: string;
  rating: number;
  correct: number;
  chosen: string | null;
  answered_at: string;
  duration_ms: number;
}

export class Player extends DurableObject<Env> {
  private migrated = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => this.migrate());
  }

  private migrate(): void {
    if (this.migrated) {
      return;
    }
    const sql = this.ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    const row = sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'")
      .toArray()[0];
    const current = row ? Number(row.value) : 0;
    // Numbered steps; never edit old ones.
    if (current < 2) {
      sql.exec(`CREATE TABLE IF NOT EXISTS sessions (
        sid TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0
      )`);
      sql.exec(`CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        deck TEXT NOT NULL,
        card_id TEXT NOT NULL,
        rating INTEGER NOT NULL,
        correct INTEGER NOT NULL,
        chosen TEXT,
        answered_at TEXT NOT NULL,
        duration_ms INTEGER NOT NULL,
        received_at INTEGER NOT NULL
      )`);
    }
    if (current < SCHEMA_VERSION) {
      sql.exec(
        "INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)",
        String(SCHEMA_VERSION),
      );
    }
    this.migrated = true;
  }

  schemaVersion(): number {
    this.migrate();
    const row = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'")
      .one();
    return Number(row.value);
  }

  private active(sid: string, now = Date.now()): boolean {
    this.migrate();
    return (
      this.ctx.storage.sql
        .exec("SELECT 1 FROM sessions WHERE sid = ? AND revoked = 0 AND expires_at > ?", sid, now)
        .toArray().length === 1
    );
  }

  createSession(sid: string, expiresAt: number): void {
    this.migrate();
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      sql.exec("DELETE FROM sessions WHERE expires_at <= ?", now);
      sql.exec(
        "INSERT INTO sessions (sid, created_at, expires_at) VALUES (?, ?, ?)",
        sid,
        now,
        expiresAt,
      );
      sql.exec(
        `UPDATE sessions SET revoked = 1 WHERE revoked = 0 AND sid NOT IN
          (SELECT sid FROM sessions WHERE revoked = 0 ORDER BY created_at DESC, rowid DESC LIMIT ?)`,
        MAX_ACTIVE_SESSIONS,
      );
    });
  }

  checkSession(sid: string): boolean {
    return this.active(sid);
  }

  revokeSession(sid: string): Authed<null> {
    if (!this.active(sid)) {
      return { ok: false, reason: "unauthorized" };
    }
    this.ctx.storage.sql.exec("UPDATE sessions SET revoked = 1 WHERE sid = ?", sid);
    return { ok: true, value: null };
  }

  revokeAllSessions(sid: string): Authed<null> {
    if (!this.active(sid)) {
      return { ok: false, reason: "unauthorized" };
    }
    this.ctx.storage.sql.exec("UPDATE sessions SET revoked = 1 WHERE revoked = 0");
    return { ok: true, value: null };
  }

  /** Erases everything this player stored (events and sessions). */
  async deleteEverything(sid: string): Promise<Authed<null>> {
    if (!this.active(sid)) {
      return { ok: false, reason: "unauthorized" };
    }
    await this.ctx.storage.deleteAll();
    this.migrated = false;
    return { ok: true, value: null };
  }

  /**
   * Stores `events` idempotently by id, then returns up to MAX_SYNC_EVENTS events with
   * seq > cursor (pushed ones included; clients union by id).
   */
  sync(sid: string, events: Array<ReviewEvent>, cursor: number): Authed<SyncResponse> {
    const now = Date.now();
    if (!this.active(sid, now)) {
      return { ok: false, reason: "unauthorized" };
    }
    const sql = this.ctx.storage.sql;
    const accepted: Array<string> = [];
    const fresh = events.filter((e) => Date.parse(e.answeredAt) <= now + MAX_CLOCK_SKEW_MS);
    if (fresh.length > 0) {
      const last = sql.exec<{ seq: number | null }>("SELECT max(seq) AS seq FROM events").one().seq;
      if ((last ?? 0) + fresh.length > MAX_EVENTS_PER_PLAYER) {
        return { ok: false, reason: "quota" };
      }
    }
    this.ctx.storage.transactionSync(() => {
      for (const e of fresh) {
        sql.exec(
          `INSERT OR IGNORE INTO events
            (id, deck, card_id, rating, correct, chosen, answered_at, duration_ms, received_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          e.id,
          e.deck,
          e.cardId,
          e.rating,
          e.correct ? 1 : 0,
          e.chosen === undefined ? null : JSON.stringify(e.chosen),
          e.answeredAt,
          e.durationMs,
          now,
        );
        accepted.push(e.id);
      }
    });
    const rows = sql
      .exec<EventRow>(
        "SELECT * FROM events WHERE seq > ? ORDER BY seq LIMIT ?",
        cursor,
        MAX_SYNC_EVENTS + 1,
      )
      .toArray();
    const more = rows.length > MAX_SYNC_EVENTS;
    const page = rows.slice(0, MAX_SYNC_EVENTS);
    return {
      ok: true,
      value: {
        accepted,
        events: page.map(toEvent),
        cursor: String(page.at(-1)?.seq ?? cursor),
        more,
      },
    };
  }
}

/** Rows were validated on the way in; parsing again keeps the response honest to the contract. */
function toEvent(r: EventRow): ReviewEvent {
  const event = ReviewEvent.parse({
    id: r.id,
    deck: r.deck,
    cardId: r.card_id,
    rating: r.rating,
    correct: r.correct === 1,
    chosen: r.chosen === null ? undefined : (JSON.parse(r.chosen) as unknown),
    answeredAt: r.answered_at,
    durationMs: r.duration_ms,
  });
  if (event.chosen === undefined) {
    delete event.chosen;
  }
  return event;
}
