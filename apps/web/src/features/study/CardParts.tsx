import type { BundledDeck, Card, Link as CardLink } from "@flashcards/schema";
import type { ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  GraduationCap,
  GripVertical,
  X,
} from "lucide-react";
import { motion, Reorder, useDragControls, useReducedMotion } from "motion/react";
import { courseSection } from "../../lib/queue.ts";
import type { ChoiceCard, OrderCard } from "../../lib/grading.ts";

/** Course + section line shown on every card, linking to the public course page. */
export function CardSource({ deck, card }: { deck: BundledDeck; card: Card }) {
  const { course, section } = courseSection(deck, card);
  if (!course) {
    return null;
  }
  return (
    <a
      href={course.url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="card-source"
      className="inline-flex min-h-11 items-center gap-1.5 text-xs text-slate-600 hover:underline dark:text-slate-400"
    >
      <GraduationCap aria-hidden className="size-4 shrink-0" />
      <span>
        {course.title}
        {section ? ` / ${section.title}` : ""}
      </span>
    </a>
  );
}

export function SkillBuilderLink({ deck, card }: { deck: BundledDeck; card: Card }) {
  const { course, section } = courseSection(deck, card);
  if (!course) {
    return null;
  }
  return (
    <a
      href={course.url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="skillbuilder-link"
      className="flex min-h-11 items-center gap-3 rounded-xl bg-amber-100 p-3 text-amber-950 ring-1 ring-amber-300 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-800 dark:hover:bg-amber-900"
    >
      <GraduationCap aria-hidden className="size-6 shrink-0" />
      <span className="flex-1">
        <span className="block font-semibold">Learn this in Skill Builder</span>
        <span className="block text-sm">
          {course.title}
          {section ? `, section "${section.title}"` : ""}
        </span>
      </span>
      <ExternalLink aria-hidden className="size-4 shrink-0" />
    </a>
  );
}

export function LearnMore({ links }: { links: ReadonlyArray<CardLink> | undefined }) {
  if (!links?.length) {
    return null;
  }
  return (
    <div className="text-sm">
      <h3 className="font-medium">Learn more</h3>
      <ul className="mt-1 space-y-1">
        {links.map((l) => (
          <li key={l.url}>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-700 underline dark:text-sky-300"
            >
              {l.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Front/back with a 3D flip; with prefers-reduced-motion, a cross-fade. */
export function FlipFaces({
  card,
  flipped,
  onFlip,
}: {
  card: Extract<Card, { type: "flip" }>;
  flipped: boolean;
  onFlip: () => void;
}) {
  const reduce = useReducedMotion();
  const face =
    "[grid-area:1/1] flex min-h-40 flex-col justify-center rounded-xl p-4 text-left text-lg backface-hidden";
  return (
    <button
      type="button"
      onClick={onFlip}
      aria-label={flipped ? "Show the question" : "Show the answer"}
      className="block w-full rounded-xl [perspective:1200px]"
    >
      <motion.span
        className="grid [transform-style:preserve-3d]"
        initial={false}
        animate={reduce ? {} : { rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.45, ease: "easeInOut" }}
      >
        <motion.span
          className={`${face} bg-slate-100 dark:bg-slate-800`}
          aria-hidden={flipped}
          initial={false}
          animate={reduce ? { opacity: flipped ? 0 : 1 } : {}}
        >
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Question
          </span>
          <span className="mt-1">{card.prompt}</span>
          <span className="mt-3 text-xs text-slate-500">Tap to flip</span>
        </motion.span>
        <motion.span
          className={`${face} bg-sky-50 dark:bg-sky-950 ${reduce ? "" : "[transform:rotateY(180deg)]"}`}
          aria-hidden={!flipped}
          data-testid="card-answer"
          initial={false}
          animate={reduce ? { opacity: flipped ? 1 : 0 } : {}}
        >
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Answer</span>
          <span className="mt-1">{card.answer}</span>
        </motion.span>
      </motion.span>
    </button>
  );
}

export function ChoiceList({
  card,
  choices,
  selected,
  revealed,
  onToggle,
}: {
  card: ChoiceCard;
  choices: ChoiceCard["choices"];
  selected: ReadonlySet<string>;
  revealed: boolean;
  onToggle: (text: string) => void;
}) {
  const single = card.type === "single";
  return (
    <div
      role={single ? "radiogroup" : "group"}
      aria-label={single ? "Pick one answer" : "Pick all that apply"}
      className="space-y-2"
    >
      {!single && (
        <p className="text-sm text-slate-600 dark:text-slate-400">Pick all that apply.</p>
      )}
      {choices.map((c, i) => {
        const chosen = selected.has(c.text);
        let tone = chosen
          ? "border-sky-600 bg-sky-50 dark:border-sky-400 dark:bg-sky-950"
          : "border-slate-300 dark:border-slate-700";
        let mark: ReactNode = null;
        if (revealed) {
          if (c.correct) {
            tone = "border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950";
            mark = (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                <Check aria-hidden className="size-4" />
                {chosen ? "Correct answer, your pick" : "Correct answer"}
              </span>
            );
          } else if (chosen) {
            tone = "border-rose-600 bg-rose-50 dark:border-rose-400 dark:bg-rose-950";
            mark = (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-800 dark:text-rose-200">
                <X aria-hidden className="size-4" /> Your pick, not right
              </span>
            );
          } else {
            tone = "border-slate-200 opacity-70 dark:border-slate-800";
          }
        }
        return (
          <div key={c.text}>
            <button
              type="button"
              role={single ? "radio" : "checkbox"}
              aria-checked={chosen}
              data-testid={`choice-${i}`}
              data-correct={revealed ? String(c.correct) : undefined}
              disabled={revealed}
              onClick={() => onToggle(c.text)}
              className={`flex min-h-11 w-full flex-col items-start gap-1 rounded-xl border-2 p-3 text-left ${tone}`}
            >
              <span>{c.text}</span>
              {mark}
              {revealed && chosen && !c.correct && c.why && (
                <span data-testid={`why-${i}`} className="text-sm text-rose-900 dark:text-rose-100">
                  {c.why}
                </span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function OrderItem({
  step,
  index,
  count,
  revealed,
  correctHere,
  move,
}: {
  step: string;
  index: number;
  count: number;
  revealed: boolean;
  correctHere: boolean;
  move: (from: number, to: number) => void;
}) {
  const controls = useDragControls();
  const tone = !revealed
    ? "border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
    : correctHere
      ? "border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950"
      : "border-rose-600 bg-rose-50 dark:border-rose-400 dark:bg-rose-950";
  const btn =
    "grid size-11 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-200 dark:hover:bg-slate-800";
  return (
    <Reorder.Item
      value={step}
      dragListener={false}
      dragControls={controls}
      data-testid={`order-item-${index}`}
      className={`flex items-center gap-1 rounded-xl border-2 p-1 ${tone}`}
    >
      <span
        aria-hidden
        onPointerDown={(e) => !revealed && controls.start(e)}
        className={`grid size-11 shrink-0 touch-none place-items-center text-slate-500 ${revealed ? "" : "cursor-grab"}`}
      >
        <GripVertical className="size-5" />
      </span>
      <span className="flex-1 py-2">
        <span className="sr-only">Position {index + 1}: </span>
        {step}
      </span>
      <button
        type="button"
        className={btn}
        aria-label={`Move "${step}" up`}
        data-testid={`move-up-${index}`}
        disabled={revealed || index === 0}
        onClick={() => move(index, index - 1)}
      >
        <ArrowUp aria-hidden className="size-5" />
      </button>
      <button
        type="button"
        className={btn}
        aria-label={`Move "${step}" down`}
        data-testid={`move-down-${index}`}
        disabled={revealed || index === count - 1}
        onClick={() => move(index, index + 1)}
      >
        <ArrowDown aria-hidden className="size-5" />
      </button>
    </Reorder.Item>
  );
}

export function OrderList({
  card,
  order,
  revealed,
  onChange,
}: {
  card: OrderCard;
  order: ReadonlyArray<string>;
  revealed: boolean;
  onChange: (order: Array<string>) => void;
}) {
  const move = (from: number, to: number) => {
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  return (
    <div>
      <p className="mb-2 text-sm text-slate-600 dark:text-slate-400">
        Drag the handles or use the arrows to put the steps in order.
      </p>
      <Reorder.Group
        axis="y"
        values={[...order]}
        onReorder={onChange}
        as="ol"
        className="space-y-2"
      >
        {order.map((step, i) => (
          <OrderItem
            key={step}
            step={step}
            index={i}
            count={order.length}
            revealed={revealed}
            correctHere={card.steps[i] === step}
            move={move}
          />
        ))}
      </Reorder.Group>
    </div>
  );
}
