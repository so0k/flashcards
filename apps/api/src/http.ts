import type { Env } from "./env.ts";

/** CORS for exactly SPA_ORIGIN. Added to every response, errors included, so browsers can read them. */
export function corsHeaders(env: Env, req: Request): Record<string, string> {
  return req.headers.get("Origin") === env.SPA_ORIGIN
    ? { "Access-Control-Allow-Origin": env.SPA_ORIGIN, Vary: "Origin" }
    : { Vary: "Origin" };
}

export function preflight(env: Env, req: Request): Response {
  const cors = corsHeaders(env, req);
  if (!cors["Access-Control-Allow-Origin"]) {
    return new Response(null, { status: 403, headers: cors });
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...cors,
      "Access-Control-Allow-Methods": "GET, POST, DELETE",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "600",
    },
  });
}

export const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
