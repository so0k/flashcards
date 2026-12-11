// Shared e2e helpers: the fixture deck (loaded and validated from decks/) and card answering.
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { BundledDeck, Card } from "../packages/schema/src/content.ts";
import { loadDecks } from "../packages/schema/src/load.ts";

const loaded = loadDecks(fileURLToPath(new URL("../decks", import.meta.url)));
export const sample: BundledDeck = loaded.decks.find((d) => d.id === "sample")!;

/** The fixture card currently shown, identified by its prompt. */
export async function currentCard(page: Page): Promise<Card> {
  const card = page.getByTestId("card");
  await expect(card, "a card is shown").toBeVisible();
  const text = await card.innerText();
  const found = sample.cards.find((c) => text.includes(c.prompt));
  expect(found, `the shown card is a fixture card: ${text.slice(0, 80)}`).toBeDefined();
  return found!;
}

/** Click the choices whose correctness matches `correct` (all correct ones, or one wrong one). */
export async function pickChoices(page: Page, card: Card, correct: boolean) {
  if (card.type !== "single" && card.type !== "multi") {
    throw new Error(`not a choice card: ${card.id}`);
  }
  const n = card.choices.length;
  let picked = false;
  for (let i = 0; i < n; i++) {
    const el = page.getByTestId(`choice-${i}`);
    const text = (await el.innerText()).trim();
    const choice = card.choices.find((c) => text.startsWith(c.text))!;
    if (correct ? choice.correct : !choice.correct && !picked) {
      await el.click();
      picked = true;
    }
  }
}

/** Sort an order card with the up buttons (the keyboard/touch fallback to dragging). */
export async function sortSteps(page: Page, steps: ReadonlyArray<string>) {
  for (let target = 0; target < steps.length; target++) {
    for (let i = target; i < steps.length; i++) {
      const text = await page.getByTestId(`order-item-${i}`).innerText();
      if (text.includes(steps[target])) {
        for (let j = i; j > target; j--) {
          await page.getByTestId(`move-up-${j}`).click();
        }
        break;
      }
    }
  }
}

/** Answer the current card correctly and accept the suggested rating (Good). */
export async function answerCorrectly(page: Page) {
  const card = await currentCard(page);
  if (card.type === "flip") {
    await page.getByTestId("reveal").click();
  } else {
    if (card.type === "order") {
      await sortSteps(page, card.steps);
    } else {
      await pickChoices(page, card, true);
    }
    await page.getByTestId("check").click();
    await expect(page.getByTestId("result"), `${card.id} graded right`).toHaveAttribute(
      "data-correct",
      "true",
    );
  }
  await page.getByTestId("rate-good").click();
  return card;
}

/** Collect page errors and CSP violations; assert none at the end of a test. */
export function watchErrors(page: Page) {
  const errors: Array<string> = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/i.test(m.text())) {
      errors.push(m.text());
    }
  });
  return errors;
}

/** Swipe the card: real touch events on mobile projects (via CDP), mouse drag on desktop. */
export async function swipeCard(page: Page, dx: number, dy: number, touch: boolean) {
  const box = (await page.getByTestId("card").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + Math.min(40, box.height / 2);
  const steps = 12;
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    const at = (i: number) => [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i) });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
    return;
  }
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps);
  }
  await page.mouse.up();
}

/** A real touch scroll (finger moves up by `dy` px from x,y), as a phone user would scroll. */
export async function touchScroll(page: Page, x: number, y: number, dy: number) {
  // Raw touch events: Input.synthesizeScrollGesture does nothing in headless Chromium on Linux.
  const cdp = await page.context().newCDPSession(page);
  const at = (to: number) => [{ x: Math.round(x), y: Math.round(y - to) }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
  for (let i = 1; i <= 10; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: at((dy * i) / 10),
    });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

/** Review events written to an IndexedDB event log (the signed-out log by default). */
export function storedEvents(page: Page, db = "flashcards-events"): Promise<number> {
  return page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const conn = open.result;
          if (!conn.objectStoreNames.contains("events")) {
            conn.close();
            resolve(0);
            return;
          }
          const count = conn.transaction("events").objectStore("events").count();
          count.onsuccess = () => {
            conn.close();
            resolve(count.result);
          };
          count.onerror = () => reject(count.error);
        };
      }),
    db,
  );
}

/** Wait until `n` answers are in IndexedDB: the write follows the UI update, so a reload may race it. */
export async function expectStored(page: Page, n: number, db?: string) {
  await expect
    .poll(() => storedEvents(page, db), { message: `${n} answers written to IndexedDB` })
    .toBe(n);
}

/** Answer the current choice card wrongly and accept the prefilled Again. */
export async function answerWrongly(page: Page) {
  const card = await currentCard(page);
  await pickChoices(page, card, false);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("result"), `${card.id} graded wrong`).toHaveAttribute(
    "data-correct",
    "false",
  );
  await page.getByTestId("rate-again").click();
  return card;
}
