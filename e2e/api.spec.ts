import { expect, test } from "@playwright/test";
import { API_URL, CLIENT_ID, IDP_URL, SPA_ORIGIN } from "./stack.mjs";

// A fresh player per run and project: picker accounts belong to the UI specs.
const PLAYER = `2${String(Date.now())}${String(Math.floor(Math.random() * 1e6))}`;

// API-level round trip against the real local stack: fake Google ID token -> session -> sync.
test("sign in with a fake Google token, sync, sign out", async ({ request }) => {
  const issued = await request.post(`${IDP_URL}/issue`, {
    data: { sub: PLAYER, aud: CLIENT_ID },
  });
  expect(issued.ok(), "fake IdP issues an ID token").toBe(true);
  const { credential } = await issued.json();

  const headers = { Origin: SPA_ORIGIN };
  const signin = await request.post(`${API_URL}/auth/google`, { headers, data: { credential } });
  expect(signin.status(), "POST /auth/google").toBe(200);
  const { token } = await signin.json();
  const auth = { ...headers, Authorization: `Bearer ${token}` };

  const id = crypto.randomUUID();
  const event = {
    id,
    deck: "_sample",
    cardId: "c1",
    rating: 3,
    correct: true,
    answeredAt: new Date().toISOString(),
    durationMs: 900,
  };
  const synced = await request.post(`${API_URL}/sync`, {
    headers: auth,
    data: { events: [event] },
  });
  expect(synced.status(), "POST /sync").toBe(200);
  expect((await synced.json()).accepted, "pushed event accepted").toEqual([id]);

  const out = await request.post(`${API_URL}/auth/signout`, { headers: auth });
  expect(out.status(), "POST /auth/signout").toBe(204);
  const after = await request.get(`${API_URL}/auth/session`, { headers: auth });
  expect(after.status(), "revoked session is refused").toBe(401);
});
