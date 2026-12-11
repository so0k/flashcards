import { expect, test } from "@playwright/test";
import {
  answerCorrectly,
  currentCard,
  expectStored,
  pickChoices,
  sample,
  swipeCard,
  touchScroll,
  watchErrors,
} from "./helpers.ts";

const course = sample.courseList[0];

test("study a full due session and see the summary", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./");
  await expect(page.getByTestId("due-count-sample"), "all fixture cards due").toHaveText(
    String(sample.cards.length),
  );
  await page.getByTestId("deck-tile-sample").click();
  await page.getByTestId("mode-due").click();
  for (let i = 0; i < sample.cards.length; i++) {
    await expect(page.getByTestId("session-position"), `position ${i + 1}`).toHaveText(
      `${i + 1} / ${sample.cards.length}`,
    );
    await answerCorrectly(page);
  }
  const summary = page.getByTestId("session-summary");
  await expect(summary, "summary after the last card").toBeVisible();
  await expect(page.getByTestId("summary-score"), "perfect score").toContainText(
    `${sample.cards.length} of ${sample.cards.length} right`,
  );
  expect(errors, "no page errors or CSP violations").toEqual([]);
});

test("a wrong answer shows the why, the explanation and the Skill Builder link", async ({
  page,
}) => {
  await page.goto("./sample/study/due");
  // Lesson order: the flip card first, then the single-choice card.
  await page.getByTestId("reveal").click();
  await page.getByTestId("rate-good").click();
  const card = await currentCard(page);
  expect(card.type, "second card is single choice").toBe("single");
  await pickChoices(page, card, false);
  await page.getByTestId("check").click();

  await expect(page.getByTestId("result"), "graded wrong").toHaveAttribute("data-correct", "false");
  await expect(page.getByTestId("result-live"), "announced to screen readers").toHaveText(
    /Not quite/,
  );
  const why = page.locator('[data-testid^="why-"]');
  await expect(why, "the why of the chosen wrong choice").toHaveCount(1);
  const wrongWhys =
    card.type === "single" ? card.choices.flatMap((c) => (c.why ? [c.why] : [])) : [];
  expect(wrongWhys, "why text comes from the card").toContain((await why.innerText()).trim());
  await expect(page.getByTestId("explanation"), "explanation").toHaveText(card.explain);
  const link = page.getByTestId("skillbuilder-link");
  await expect(link, "Skill Builder link").toBeVisible();
  await expect(link, "links to the course page").toHaveAttribute("href", course.url);
  const section = course.sections.find((s) => s.id === card.section)!;
  await expect(link, "names the section").toContainText(section.title);
  await expect(page.getByTestId("rate-again"), "Again is prefilled").toHaveAttribute(
    "data-suggested",
    "true",
  );
  await page.getByTestId("rate-again").click();
  // Again requeues the card once at the end of the session.
  await expect(page.getByTestId("session-position"), "requeued").toHaveText(
    `3 / ${sample.cards.length + 1}`,
  );
});

test("phones: a long explanation scrolls from the card and the Skill Builder link opens a new tab", async ({
  page,
  context,
  hasTouch,
}) => {
  test.skip(!hasTouch, "touch scrolling is a phone story (pixel-7, iphone-15)");
  await context.route(`${course.url}**`, (r) =>
    r.fulfill({ contentType: "text/html", body: "<title>Skill Builder</title>" }),
  );
  await page.goto("./sample/study/due");
  await page.getByTestId("reveal").click();
  await page.getByTestId("rate-good").click();
  const card = await currentCard(page);
  await pickChoices(page, card, false);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("result"), "graded wrong").toHaveAttribute("data-correct", "false");

  const link = page.getByTestId("skillbuilder-link");
  const bar = page.getByTestId("action-bar");
  // How far the link's bottom sits below the top of the fixed rating bar.
  const hidden = async () => {
    const l = (await link.boundingBox())!;
    return l.y + l.height - (await bar.boundingBox())!.y;
  };
  expect(
    await hidden(),
    "the long explanation pushes the link below the rating bar",
  ).toBeGreaterThan(0);

  const box = (await page.getByTestId("card").boundingBox())!;
  const start = await page.evaluate(() => scrollY);
  await touchScroll(page, box.x + box.width / 2, Math.max(box.y + 40, 120), 200);
  await expect
    .poll(() => page.evaluate(() => scrollY), {
      message: "a vertical swipe that starts on the revealed card scrolls the page",
    })
    .toBeGreaterThan(start);
  const viewport = page.viewportSize()!;
  for (let i = 0; i < 10 && (await hidden()) > 0; i++) {
    await touchScroll(page, viewport.width / 2, viewport.height / 3, 200);
  }
  expect(
    await hidden(),
    "scrolled the Skill Builder link above the rating bar",
  ).toBeLessThanOrEqual(0);

  await expect(link, "links to the course page").toHaveAttribute("href", course.url);
  await expect(link, "opens in a new tab").toHaveAttribute("target", "_blank");
  const studyUrl = page.url();
  const popup = page.waitForEvent("popup");
  await link.click();
  const tab = await popup;
  await expect(tab, "the new tab shows the course").toHaveURL(course.url);
  await tab.close();
  expect(page.url(), "the study session stays open").toBe(studyUrl);
  await expect(page.getByTestId("card"), "same card still shown").toHaveAttribute(
    "data-revealed",
    "true",
  );
});

test("flip card: Space reveals, ArrowRight rates Good, swipe left rates Again", async ({
  page,
  hasTouch,
}) => {
  await page.goto("./sample/study/course?course=basics");
  const card = page.getByTestId("card");
  await expect(card, "flip card first").toHaveAttribute("data-type", "flip");
  await page.keyboard.press("Space");
  await expect(card, "revealed by Space").toHaveAttribute("data-revealed", "true");
  await expect(page.getByTestId("card-answer"), "answer face shown").toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(card, "next card after ArrowRight").toHaveAttribute("data-type", "single");

  // Back to a fresh run to swipe the flip card.
  await page.goto("./sample/study/course?course=basics");
  await page.getByTestId("reveal").click();
  await swipeCard(page, -220, 0, hasTouch);
  await expect(page.getByTestId("session-position"), "swipe left = Again requeues").toHaveText(
    `2 / ${sample.cards.length + 1}`,
  );
});

test("progress persists after a reload", async ({ page }) => {
  await page.goto("./sample/study/due");
  await answerCorrectly(page);
  await answerCorrectly(page);
  await expectStored(page, 2);
  await page.goto("./");
  await page.reload();
  await expect(page.getByTestId("due-count-sample"), "two cards no longer due").toHaveText(
    String(sample.cards.length - 2),
  );
  await page.getByRole("link", { name: "Progress" }).click();
  const list = page.getByTestId("rehearsal-list");
  await expect(list.getByRole("listitem"), "one rehearsal").toHaveCount(1);
  await expect(list, "two right answers").toContainText("2/2");
  await expect(
    page.getByTestId("progress-know-well-sample"),
    "known concepts listed",
  ).toBeVisible();
});

test("local-only mode works with the API down, even with a stale session", async ({ page }) => {
  const errors = watchErrors(page);
  await page.route("http://localhost:*/sync", (r) => r.abort("connectionrefused"));
  await page.route("http://localhost:*/auth/**", (r) => r.abort("connectionrefused"));
  await page.addInitScript(() => {
    localStorage.setItem(
      "flashcards.session",
      JSON.stringify({ token: "stale", expiresAt: new Date(Date.now() + 864e5).toISOString() }),
    );
  });
  await page.goto("./sample/study/due");
  await expect(page.getByTestId("sync-status"), "API down shows offline").toHaveAttribute(
    "data-state",
    "offline",
  );
  await answerCorrectly(page);
  await answerCorrectly(page);
  await expectStored(page, 2);
  await page.reload();
  await page.goto("./");
  await expect(page.getByTestId("due-count-sample"), "answers kept locally").toHaveText(
    String(sample.cards.length - 2),
  );
  await expect(page.getByTestId("sync-status"), "pending events shown").toContainText("2 to sync");
  expect(errors, "no page errors").toEqual([]);
});

test("exam drill holds explanations until the end", async ({ page }) => {
  await page.goto("./sample/study/exam");
  await expect(page.getByTestId("exam-timer"), "timed").toBeVisible();
  const first = await currentCard(page);
  await pickChoices(page, first, false);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("explanation"), "no explanation mid-exam").toHaveCount(0);
  while (await page.getByTestId("card").isVisible()) {
    await pickChoices(page, await currentCard(page), true);
    await page.getByTestId("check").click();
  }
  await expect(page.getByTestId("exam-review"), "review at the end").toBeVisible();
  await expect(
    page.getByTestId("exam-review").getByTestId("skillbuilder-link"),
    "Skill Builder link for the wrong answer",
  ).toHaveCount(1);
});
