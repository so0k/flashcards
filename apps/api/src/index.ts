import { API_PATHS } from "@flashcards/schema";
import { SessionConfigError } from "./auth/session.ts";
import type { Env } from "./env.ts";
import { corsHeaders, fail, preflight } from "./http.ts";
import type { Cors } from "./http.ts";
import { authGoogle, sessionInfo, signout, signoutAll } from "./routes/auth.ts";
import { health } from "./routes/health.ts";
import { deleteMe } from "./routes/me.ts";
import { sync } from "./routes/sync.ts";

export { Player } from "./player/player.ts";

type Handler = (req: Request, env: Env, cors: Cors) => Promise<Response>;

const routes = {
  [API_PATHS.health]: { GET: async (_req, _env, cors) => health(cors) },
  [API_PATHS.authGoogle]: { POST: authGoogle },
  [API_PATHS.session]: { GET: sessionInfo, DELETE: signout },
  [API_PATHS.signout]: { POST: signout },
  [API_PATHS.signoutAll]: { POST: signoutAll },
  [API_PATHS.sync]: { POST: sync },
  [API_PATHS.me]: { DELETE: deleteMe },
} satisfies Record<string, Partial<Record<string, Handler>>>;
const routeTable: ReadonlyMap<string, Partial<Record<string, Handler>>> = new Map(
  Object.entries(routes),
);

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const cors = corsHeaders(env, req);
    if (req.method === "OPTIONS") {
      return preflight(env, req);
    }
    try {
      const methods = routeTable.get(url.pathname);
      if (!methods) {
        return fail(404, "not_found", cors);
      }
      const handler = methods[req.method];
      if (!handler) {
        return fail(405, "method_not_allowed", cors);
      }
      // A browser on another site gets no CORS grant anyway; refuse before any work is done.
      const origin = req.headers.get("Origin");
      if (origin !== null && origin !== env.SPA_ORIGIN && url.pathname !== API_PATHS.health) {
        return fail(403, "forbidden_origin", cors);
      }
      return await handler(req, env, cors);
    } catch (error) {
      if (error instanceof SessionConfigError) {
        console.error("config: SESSION_SECRET is missing or too short");
        return fail(500, "session_misconfigured", cors);
      }
      console.error(
        "unhandled",
        error instanceof Error ? `${error.name}: ${error.message}` : "unknown",
      );
      return fail(500, "internal", cors);
    }
  },
} satisfies ExportedHandler<Env>;
