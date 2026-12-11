// Shared contract between apps/web and apps/api. Both sides validate with these schemas.
import { z } from "zod";

export const API_PATHS = {
  health: "/health",
  /** POST { credential } (Google ID token) -> SessionResponse */
  authGoogle: "/auth/google",
  /**
   * GET with Bearer -> SessionInfoResponse (who am I, expiry).
   * DELETE with Bearer -> 204; revokes this session (same as POST signout).
   */
  session: "/auth/session",
  /** POST with Bearer -> 204; revokes this session in the player's Durable Object. */
  signout: "/auth/signout",
  /** POST with Bearer -> 204; revokes every session of this player (all devices). */
  signoutAll: "/auth/signout-all",
  /** POST SyncRequest with Bearer -> SyncResponse */
  sync: "/sync",
  /** DELETE with Bearer -> 204; erases all of the player's server data (events and sessions). */
  me: "/me",
} as const;

export const Rating = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
export type Rating = z.infer<typeof Rating>; // FSRS: 1 Again, 2 Hard, 3 Good, 4 Easy

/** One answered card. Immutable and idempotent by `id`: the log is append-only on both sides. */
export const ReviewEvent = z.strictObject({
  id: z.uuid(),
  deck: z.string().min(1),
  cardId: z.string().min(1),
  rating: Rating,
  correct: z.boolean(),
  chosen: z.array(z.string()).optional(),
  answeredAt: z.iso.datetime({ offset: true }),
  durationMs: z.number().int().nonnegative().max(86_400_000),
});
export type ReviewEvent = z.infer<typeof ReviewEvent>;

export const MAX_SYNC_EVENTS = 500;

/** Push local events the server has not acknowledged; pull everything after `cursor`. */
export const SyncRequest = z.strictObject({
  events: z.array(ReviewEvent).max(MAX_SYNC_EVENTS),
  /** Opaque cursor from the previous SyncResponse; omit for a full pull. */
  cursor: z.string().optional(),
});
export type SyncRequest = z.infer<typeof SyncRequest>;

export const SyncResponse = z.strictObject({
  /** Ids of the pushed events the server now holds (new or already known). */
  accepted: z.array(z.uuid()),
  /** Events stored after `cursor`, from any device, in server order. */
  events: z.array(ReviewEvent),
  cursor: z.string(),
  /** true when more events remain after `cursor`; call sync again. */
  more: z.boolean(),
});
export type SyncResponse = z.infer<typeof SyncResponse>;

export const AuthGoogleRequest = z.strictObject({ credential: z.string().min(1) });
export type AuthGoogleRequest = z.infer<typeof AuthGoogleRequest>;

/** Worker-minted Bearer session (7 days, revocable). Kept by the SPA in localStorage. */
export const SessionResponse = z.strictObject({
  token: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type SessionResponse = z.infer<typeof SessionResponse>;

/** GET /auth/session: the signed-in player's Google `sub` and when this session expires. */
export const SessionInfoResponse = z.strictObject({
  sub: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type SessionInfoResponse = z.infer<typeof SessionInfoResponse>;

export const SESSION_STORAGE_KEY = "flashcards.session";

export const ErrorResponse = z.strictObject({ error: z.string(), detail: z.string().optional() });
export type ErrorResponse = z.infer<typeof ErrorResponse>;
