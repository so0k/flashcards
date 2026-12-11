// Cross-device user stories (docs/user-stories.md): a "phone" (Pixel 7) and a "laptop" (desktop)
// browser context per story, both signing in with the fake Google picker. The stories share the
// alice and bob accounts, so they run in order (one worker) and each starts from erased accounts.
import { expect, test } from "@playwright/test";
import type { APIRequestContext, Browser, BrowserContext, Page } from "@playwright/test";
import { devices } from "@playwright/test";
import {
  answerCorrectly,
  answerWrongly,
  currentCard,
  expectStored,
  sample,
  storedEvents,
} from "./helpers.ts";
import { AuthGoogleRequest, SessionResponse, SyncResponse } from "../packages/schema/src/api.ts";
import { API_URL, CLIENT_ID, IDP_URL, SPA_ORIGIN, SPA_URL } from "./stack.mjs";

const ACCOUNTS = { alice: "100000000000000000001", bob: "100000000000000000002" } as const;
type Name = keyof typeof ACCOUNTS;
const ALL = sample.cards.length;

test.describe.configure({ mode: "default", timeout: 90_000 });

async function token(request: APIRequestContext, name: Name) {
  const issued = await request.post(`${IDP_URL}/issue`, {
    data: { sub: ACCOUNTS[name], aud: CLIENT_ID },
  });
  const { credential } = AuthGoogleRequest.parse(await issued.json());
  const r = await request.post(`${API_URL}/auth/google`, {
    headers: { Origin: SPA_ORIGIN },
    data: { credential },
  });
  expect(r.status(), `API sign-in as ${name}`).toBe(200);
  return SessionResponse.parse(await r.json()).token;
}

const auth = (t: string) => ({ Origin: SPA_ORIGIN, Authorization: `Bearer ${t}` });

/** Every event the server holds for the account behind `t`. */
async function serverEvents(request: APIRequestContext, t: string) {
  const r = await request.post(`${API_URL}/sync`, { headers: auth(t), data: { events: [] } });
  expect(r.status(), "POST /sync with no events").toBe(200);
  return SyncResponse.parse(await r.json()).events.map((e) => e.id);
}

test.beforeEach(async ({ request }) => {
  for (const name of ["alice", "bob"] as const) {
    const r = await request.delete(`${API_URL}/me`, { headers: auth(await token(request, name)) });
    expect(r.status(), `erase ${name} before the story`).toBe(204);
  }
});

async function open(browser: Browser, kind: "phone" | "laptop") {
  const context = await browser.newContext({
    ...(kind === "phone" ? devices["Pixel 7"] : devices["Desktop Chrome"]),
    baseURL: SPA_URL,
  });
  const page = await context.newPage();
  await page.goto("./");
  return { context, page };
}

/** Sign in with the fake picker; answer the merge question if `merge` is given. */
async function signIn(page: Page, name: Name, merge?: boolean) {
  await page.goto("./");
  const popup = page.waitForEvent("popup");
  await page.getByTestId("sign-in").getByRole("button").click();
  await (await popup).getByRole("button", { name: new RegExp(name, "i") }).click();
  if (merge === undefined) {
    await expect(page.getByTestId("signed-in"), `${name} signed in`).toBeVisible();
    return;
  }
  await expect(page.getByTestId("merge-question"), "asked about local progress").toBeVisible();
  await page.getByTestId(merge ? "merge-yes" : "merge-no").click();
  await expect(page.getByTestId("signed-in"), `${name} signed in`).toBeVisible();
}

/** In-app navigation home: no reload, so pending timers and status messages survive. */
const home = (page: Page) => page.getByRole("link", { name: "Flashcards", exact: true }).click();

/** The IndexedDB log in use: the device log, or `flashcards-events:<sub>` for another account. */
async function activeDb(page: Page) {
  const [account, device] = await page.evaluate(() => [
    localStorage.getItem("flashcards.account") ?? "",
    localStorage.getItem("flashcards.device") ?? "",
  ]);
  const sub = /"sub":"(\d+)"/.exec(account)?.[1];
  const owner = /"owner":"(\d+)"/.exec(device)?.[1];
  return sub && sub !== owner ? `flashcards-events:${sub}` : "flashcards-events";
}

async function expectSynced(page: Page, what: string) {
  await home(page);
  await expect(page.getByTestId("sync-status"), what).toHaveText("Synced", { timeout: 15_000 });
}

/** Answer `n` due cards; the first choice card is answered wrongly (Again requeues it). */
async function study(page: Page, n: number, oneWrong = false) {
  const db = await activeDb(page);
  const before = await storedEvents(page, db);
  await page.goto("./sample/study/due");
  let wrong = oneWrong;
  for (let i = 0; i < n; i++) {
    const card = await currentCard(page);
    if (wrong && card.type === "single") {
      await answerWrongly(page);
      wrong = false;
    } else {
      await answerCorrectly(page);
    }
  }
  await expectStored(page, before + n, db);
}

/** What a learner sees of their progress: due count, mastery lists, rehearsal history. */
async function progressView(page: Page) {
  await home(page);
  const due = await page.getByTestId("due-count-sample").innerText();
  await page.getByRole("link", { name: "Progress" }).click();
  const list = page.getByTestId("rehearsal-list");
  await expect(list, "rehearsal history shown").toBeVisible();
  const heading = async (id: string) =>
    (await page.getByTestId(id).getByRole("heading").innerText()).trim();
  return {
    due,
    brushUp: await heading("progress-brush-up-sample"),
    learning: await heading("progress-learning-sample"),
    knowWell: await heading("progress-know-well-sample"),
    rehearsals: (await list.getByRole("listitem").allInnerTexts()).map((t) => t.trim()),
  };
}

const sessionToken = async (page: Page) =>
  SessionResponse.parse(
    JSON.parse((await page.evaluate(() => localStorage.getItem("flashcards.session"))) ?? "null"),
  ).token;

const close = (...contexts: Array<BrowserContext>) => Promise.all(contexts.map((c) => c.close()));

test("S1 alice studies on her phone, signs in, and her laptop shows the same progress", async ({
  browser,
}) => {
  const phone = await open(browser, "phone");
  await study(phone.page, 5, true);
  await signIn(phone.page, "alice", true);
  await expectSynced(phone.page, "phone pushed the 5 answers");
  const onPhone = await progressView(phone.page);
  expect(onPhone.due, "phone: every card answered right in the end").toBe("0");
  expect(onPhone.rehearsals, "phone: one rehearsal").toEqual([expect.stringContaining("4/5")]);

  const laptop = await open(browser, "laptop");
  await signIn(laptop.page, "alice");
  await expectSynced(laptop.page, "laptop pulled alice's answers");
  expect(await progressView(laptop.page), "laptop shows the phone's progress").toEqual(onPhone);
  await close(phone.context, laptop.context);
});

test("S2 bob signs in on alice's phone after she signs out and never sees her progress", async ({
  browser,
  request,
}) => {
  const phone = await open(browser, "phone");
  await study(phone.page, 2);
  await signIn(phone.page, "alice", true);
  await expectSynced(phone.page, "alice synced");
  await phone.page.getByTestId("sign-out").click();
  await phone.page.getByTestId("sign-out-keep").click();
  await expect(phone.page.getByTestId("sync-status"), "alice signed out").toHaveAttribute(
    "data-state",
    "local",
  );

  await signIn(phone.page, "bob");
  await expectSynced(phone.page, "bob synced");
  await expect(phone.page.getByTestId("due-count-sample"), "bob sees all cards due").toHaveText(
    String(ALL),
  );
  await phone.page.getByRole("link", { name: "Progress" }).click();
  await expect(phone.page.getByTestId("rehearsal-list"), "bob has no rehearsals").toHaveCount(0);

  await study(phone.page, 1);
  await expectSynced(phone.page, "bob's answer synced");
  const onBob = await serverEvents(request, await sessionToken(phone.page));
  expect(onBob, "only bob's one answer is on bob's account").toHaveLength(1);
  const onAlice = await serverEvents(request, await token(request, "alice"));
  expect(onAlice, "alice's two answers stay on alice's account").toHaveLength(2);
  expect(
    onBob.filter((id) => onAlice.includes(id)),
    "none of alice's answers on bob's account",
  ).toEqual([]);
  expect(await storedEvents(phone.page), "alice's log on the phone untouched").toBe(2);

  await phone.page.getByTestId("sign-out").click();
  await phone.page.getByTestId("sign-out-keep").click();
  await expect(
    phone.page.getByTestId("due-count-sample"),
    "signed out: alice's kept log",
  ).toHaveText(String(ALL - 2));
  await close(phone.context);
});

test("S3 answers made while the API is unreachable sync when it comes back", async ({
  browser,
}) => {
  const phone = await open(browser, "phone");
  await signIn(phone.page, "alice");
  await expectSynced(phone.page, "alice signed in on the phone");
  await phone.context.route(`${API_URL}/**`, (r) => r.abort("connectionrefused"));
  await study(phone.page, 3);
  await home(phone.page);
  await expect(phone.page.getByTestId("sync-status"), "queued while offline").toHaveText(
    "Offline, 3 to sync",
    { timeout: 15_000 },
  );

  await phone.context.unroute(`${API_URL}/**`);
  // The browser fires "online" when connectivity returns; the app syncs on it.
  await phone.page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(phone.page.getByTestId("sync-status"), "queue flushed").toHaveText("Synced", {
    timeout: 15_000,
  });

  const laptop = await open(browser, "laptop");
  await signIn(laptop.page, "alice");
  await expectSynced(laptop.page, "laptop synced");
  await expect(
    laptop.page.getByTestId("due-count-sample"),
    "the laptop sees the 3 offline answers",
  ).toHaveText(String(ALL - 3));
  await close(phone.context, laptop.context);
});

test("S4 sign out everywhere on the laptop signs the phone out at its next sync", async ({
  browser,
}) => {
  const phone = await open(browser, "phone");
  await signIn(phone.page, "alice");
  await study(phone.page, 1);
  await expectSynced(phone.page, "phone synced one answer");
  const laptop = await open(browser, "laptop");
  await signIn(laptop.page, "alice");
  await expectSynced(laptop.page, "laptop synced");
  await laptop.page.getByTestId("sign-out-all").click();
  await laptop.page.getByTestId("sign-out-keep").click();
  await expect(laptop.page.getByTestId("sync-status"), "laptop signed out").toHaveAttribute(
    "data-state",
    "local",
  );

  const refused = phone.page.waitForResponse(
    (r) => r.url() === `${API_URL}/sync` && r.request().method() === "POST",
  );
  await study(phone.page, 1);
  const res = await refused;
  expect(res.status(), "the phone's next sync is refused").toBe(401);
  expect(await res.json(), "because the session was revoked").toEqual({
    error: "session_revoked",
  });
  await home(phone.page);
  await expect(phone.page.getByTestId("sync-status"), "phone shows signed out").toHaveAttribute(
    "data-state",
    "local",
  );
  await expect(phone.page.getByTestId("sign-in"), "sign-in offered again").toBeVisible();
  await expect(phone.page.getByText(/session ended/i), "tells why").toBeVisible();
  await expect(phone.page.getByTestId("due-count-sample"), "local progress kept").toHaveText(
    String(ALL - 2),
  );
  await close(phone.context, laptop.context);
});

test("S5 after deleting her synced data, alice starts empty on a new device", async ({
  browser,
}) => {
  const phone = await open(browser, "phone");
  await signIn(phone.page, "alice");
  await study(phone.page, 2);
  await expectSynced(phone.page, "two answers synced");
  await phone.page.getByTestId("delete-synced-data").click();
  await phone.page.getByTestId("delete-synced-data-confirm").click();
  await expect(phone.page.getByTestId("sync-status"), "signed out after deleting").toHaveAttribute(
    "data-state",
    "local",
  );

  const laptop = await open(browser, "laptop");
  await signIn(laptop.page, "alice");
  await expectSynced(laptop.page, "fresh device synced");
  await expect(laptop.page.getByTestId("due-count-sample"), "nothing studied yet").toHaveText(
    String(ALL),
  );
  await laptop.page.getByRole("link", { name: "Progress" }).click();
  await expect(laptop.page.getByText("No sessions yet."), "no rehearsal history").toBeVisible();
  await close(phone.context, laptop.context);
});
