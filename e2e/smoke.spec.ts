import { expect, test } from "@playwright/test";
import { API_URL } from "./stack.mjs";

test("home loads and lists the decks", async ({ page }) => {
  const errors: Array<string> = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Pick a deck" }), "home heading").toBeVisible();
  await expect(
    page.getByTestId("deck-list").getByRole("heading", { name: "Sample Deck" }),
    "fixture deck tile",
  ).toBeVisible();
  expect(errors, "uncaught page errors").toEqual([]);
});

test("unknown paths render the SPA not-found page", async ({ page }) => {
  await page.goto("./no-such-page");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
    "SPA not-found route",
  ).toBeVisible();
});

test("the API is up", async ({ request }) => {
  const r = await request.get(`${API_URL}/health`);
  expect(r.ok(), "GET /health").toBe(true);
});
