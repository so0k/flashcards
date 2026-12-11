// One Durable Object per player, addressed by `env.PLAYER.getByName(sub)` where `sub` comes only
// from a verified token. Holds the player's sessions and review-event log (SQLite). No emails.
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.ts";

const SCHEMA_VERSION = 1;

export class Player extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => this.migrate());
  }

  private migrate(): void {
    const sql = this.ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    const row = sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'")
      .toArray()[0];
    const current = row ? Number(row.value) : 0;
    // Add numbered steps here (sessions, review events) as the features land; never edit old steps.
    if (current < SCHEMA_VERSION) {
      sql.exec(
        "INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)",
        String(SCHEMA_VERSION),
      );
    }
  }

  schemaVersion(): number {
    const row = this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'")
      .one();
    return Number(row.value);
  }
}
