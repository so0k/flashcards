import { expect, test } from "@playwright/test";
import { answerCorrectly, expectStored, sample } from "./helpers.ts";

// One picker account per project (sync.spec.ts owns alice and bob), so no project pulls
// another's answers.
const accountFor = (project: string) =>
  project === "pixel-7" ? /dave/i : project === "iphone-15" ? /erin/i : /carol/i;

test("sign in with (fake) Google, sync an answer, sign out keeps progress", async ({
  page,
}, testInfo) => {
  await page.goto("./");
  const popup = page.waitForEvent("popup");
  await page.getByTestId("sign-in").getByRole("button").click();
  const picker = await popup;
  await picker.getByRole("button", { name: accountFor(testInfo.project.name) }).click();
  await expect(page.getByTestId("signed-in"), "signed in").toBeVisible();
  await expect(page.getByTestId("sync-status"), "synced").toHaveText("Synced");
  await expect(page.getByTestId("signed-in"), "no email shown").not.toContainText("@");

  await page.goto("./sample/study/due");
  await answerCorrectly(page);
  await expectStored(page, 1);
  await page.goto("./");
  await expect(page.getByTestId("sync-status"), "answer pushed").toHaveText("Synced", {
    timeout: 10_000,
  });

  await page.getByTestId("sign-out").click();
  await page.getByTestId("sign-out-keep").click();
  await expect(page.getByTestId("sync-status"), "local again").toHaveAttribute(
    "data-state",
    "local",
  );
  await expect(page.getByTestId("due-count-sample"), "progress kept").toHaveText(
    String(sample.cards.length - 1),
  );
});
