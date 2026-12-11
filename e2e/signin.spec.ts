import { expect, test } from "@playwright/test";
import { answerCorrectly } from "./helpers.ts";

// One sign-in per project: /auth/google is rate limited (20/min per IP).
test("sign in with (fake) Google, sync an answer, sign out keeps progress", async ({ page }) => {
  await page.goto("./");
  const popup = page.waitForEvent("popup");
  await page.getByTestId("sign-in").getByRole("button").click();
  const picker = await popup;
  await picker.getByRole("button", { name: /alice/i }).click();
  await expect(page.getByTestId("signed-in"), "signed in").toBeVisible();
  await expect(page.getByTestId("sync-status"), "synced").toHaveText("Synced");
  await expect(page.getByTestId("signed-in"), "no email shown").not.toContainText("@");

  await page.goto("./sample/study/due");
  await answerCorrectly(page);
  await page.goto("./");
  await expect(page.getByTestId("sync-status"), "answer pushed").toHaveText("Synced", {
    timeout: 10_000,
  });

  await page.getByTestId("sign-out").click();
  await expect(page.getByTestId("sync-status"), "local again").toHaveAttribute(
    "data-state",
    "local",
  );
  await expect(page.getByTestId("due-count-sample"), "progress kept").not.toHaveText("4");
});
