export function MasteryBar({
  value,
  label,
  accent,
  testId,
}: {
  value: number;
  label: string;
  accent?: string;
  testId?: string;
}) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2" data-testid={testId}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
      >
        <div
          className="h-full rounded-full bg-sky-600 transition-[width] dark:bg-sky-400"
          style={{ width: `${pct}%`, backgroundColor: accent }}
        />
      </div>
      <span className="w-10 text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
        {pct}%
      </span>
    </div>
  );
}
