import { json } from "../http.ts";
import type { Cors } from "../http.ts";

export const health = (cors: Cors) => json({ ok: true }, 200, cors);
