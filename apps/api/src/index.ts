import { API_PATHS } from "@flashcards/schema";
import type { Env } from "./env.ts";
import { corsHeaders, json, preflight } from "./http.ts";
import { health } from "./routes/health.ts";

export { Player } from "./player/player.ts";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const cors = corsHeaders(env, req);
    if (req.method === "OPTIONS") {
      return preflight(env, req);
    }
    try {
      if (url.pathname === API_PATHS.health && req.method === "GET") {
        return health(cors);
      }
      // Routes still to build (see @flashcards/schema API_PATHS): auth/google, auth/session, sync.
      return json({ error: "not_found" }, 404, cors);
    } catch (error) {
      console.error("unhandled", error);
      return json({ error: "internal" }, 500, cors);
    }
  },
} satisfies ExportedHandler<Env>;
