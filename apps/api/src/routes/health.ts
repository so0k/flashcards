import { json } from "../http.ts";

export const health = (cors: Record<string, string>) => json({ ok: true }, 200, cors);
