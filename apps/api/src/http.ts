import type { Env } from "./env.ts";

export type Cors = Record<string, string>;

/** CORS for exactly SPA_ORIGIN. Added to every response, errors included, so browsers can read them. */
export function corsHeaders(env: Env, req: Request): Cors {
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

export function json(body: unknown, status: number, init: HeadersInit = {}): Response {
  const headers = new Headers(init);
  headers.set("content-type", "application/json");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}

/** JSON error body `{ error, detail? }` (ErrorResponse in @flashcards/schema). */
export function fail(status: number, error: string, cors: Cors, detail?: string): Response {
  const headers = new Headers(cors);
  if (status === 401) {
    headers.set("WWW-Authenticate", 'Bearer realm="flashcards"');
  }
  if (status === 429) {
    headers.set("Retry-After", "60");
  }
  return json(detail === undefined ? { error } : { error, detail }, status, headers);
}

export const noContent = (cors: Cors) => new Response(null, { status: 204, headers: cors });

/** Reads a JSON body of at most `maxBytes`; returns a ready error Response otherwise. */
export async function readJson(
  req: Request,
  maxBytes: number,
  cors: Cors,
): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const tooLarge = () => ({ ok: false as const, response: fail(413, "too_large", cors) });
  const declared = Number(req.headers.get("Content-Length") ?? "0");
  if (declared > maxBytes) {
    return tooLarge();
  }
  const chunks: Array<Uint8Array> = [];
  let size = 0;
  if (req.body) {
    const reader = req.body.getReader();
    for (;;) {
      const chunk: ReadableStreamReadResult<Uint8Array> = await reader.read();
      if (chunk.done) {
        break;
      }
      const { value } = chunk;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return tooLarge();
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, response: fail(400, "invalid_json", cors) };
  }
}

/** Client address as Cloudflare reports it; a fixed key when absent (local tools). */
export const clientIp = (req: Request) => req.headers.get("CF-Connecting-IP") ?? "unknown";
