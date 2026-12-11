// Zod implementation of docs/content-contract.md. Keep the two in step.
import { z } from "zod";

const kebab = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const KebabId = z.string().regex(kebab, "must be kebab-case (a-z, 0-9, single hyphens)");
const HttpsUrl = z.url({ protocol: /^https$/ });
export const Link = z.strictObject({ title: z.string().min(1), url: HttpsUrl });

export const DeckSchema = z.strictObject({
  id: KebabId,
  title: z.string().min(1),
  tagline: z.string().min(1).max(160),
  contentAsOf: z.iso.date(),
  icon: KebabId.describe("a lucide-react icon name in kebab-case"),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a #rrggbb hex colour"),
  courses: z.array(KebabId).min(1),
  further: z.array(Link).optional(),
});

export const SectionSchema = z.strictObject({ id: KebabId, title: z.string().min(1) });

export const CourseSchema = z.strictObject({
  id: KebabId,
  title: z.string().min(1),
  url: HttpsUrl,
  level: z.string().min(1).optional(),
  sections: z.array(SectionSchema).min(1),
});

const cardBase = {
  id: KebabId,
  course: KebabId,
  section: KebabId,
  concept: KebabId,
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  prompt: z.string().min(1).max(280),
  explain: z.string().min(1),
  learnMore: z.array(Link).optional(),
};

export const ChoiceSchema = z.strictObject({
  text: z.string().min(1),
  correct: z.boolean(),
  why: z.string().min(1).optional(),
});

const choices = z
  .array(ChoiceSchema)
  .min(3)
  .max(5)
  .superRefine((list, ctx) => {
    list.forEach((c, i) => {
      if (!c.correct && !c.why) {
        ctx.addIssue({
          code: "custom",
          path: [i, "why"],
          message: "every incorrect choice needs a `why`",
        });
      }
    });
    if (new Set(list.map((c) => c.text)).size !== list.length) {
      ctx.addIssue({ code: "custom", message: "choice texts must be unique" });
    }
  });

const correctCount = (c: { choices: Array<{ correct: boolean }> }) =>
  c.choices.filter((x) => x.correct).length;

export const FlipCardSchema = z.strictObject({
  ...cardBase,
  type: z.literal("flip"),
  answer: z.string().min(1).max(280),
});
export const SingleCardSchema = z
  .strictObject({ ...cardBase, type: z.literal("single"), choices })
  .refine((c) => correctCount(c) === 1, {
    path: ["choices"],
    message: "`single` needs exactly 1 correct choice",
  });
export const MultiCardSchema = z
  .strictObject({ ...cardBase, type: z.literal("multi"), choices })
  .refine((c) => correctCount(c) >= 2, {
    path: ["choices"],
    message: "`multi` needs at least 2 correct choices",
  });
export const OrderCardSchema = z.strictObject({
  ...cardBase,
  type: z.literal("order"),
  steps: z
    .array(z.string().min(1))
    .min(3)
    .max(6)
    .refine((s) => new Set(s).size === s.length, "steps must be unique"),
});

export const CardSchema = z.discriminatedUnion("type", [
  FlipCardSchema,
  SingleCardSchema,
  MultiCardSchema,
  OrderCardSchema,
]);
export const CardsFileSchema = z.array(CardSchema);

export type Link = z.infer<typeof Link>;
export type Deck = z.infer<typeof DeckSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type Course = z.infer<typeof CourseSchema>;
export type Choice = z.infer<typeof ChoiceSchema>;
export type Card = z.infer<typeof CardSchema>;
export type CardType = Card["type"];

/** One deck as shipped to the web app: courses in deck order, cards in file order. */
export interface BundledDeck extends Deck {
  /** true for fixture decks (folder name starts with `_`); only in dev/e2e bundles. */
  fixture: boolean;
  courseList: Array<Course>;
  cards: Array<Card>;
}

/** The JSON bundle written by `pnpm validate` and imported by apps/web at build time. */
export interface DeckBundle {
  version: 1;
  decks: Array<BundledDeck>;
}
