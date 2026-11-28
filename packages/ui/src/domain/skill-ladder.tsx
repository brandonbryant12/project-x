import { CheckIcon } from 'lucide-react';
import { cn } from '../lib/cn.ts';
import { LEVEL_LABELS } from './rating.tsx';

const SHORT_LEVEL_LABELS = ['Learning', 'With support', 'Independent', 'Teaching'] as const;

const barClass = (earned: boolean, isTarget: boolean) => {
  if (earned) return 'bg-primary';
  if (isTarget) return 'bg-primary-soft ring-1 ring-primary/35';
  return 'bg-sunken ring-1 ring-line';
};

const labelClass = (earned: boolean, isTarget: boolean) => {
  if (earned) return 'font-medium text-ink';
  if (isTarget) return 'font-medium text-primary-ink';
  return 'text-ink-3';
};

/**
 * Transitional 4-step ladder aligned with Daylight Studio tokens.
 * Prefer `SkillLevelTrack` in all new and redesigned screens.
 */
export const SkillLadder = ({
  heldLevels,
  targetLevel,
  compact = false,
  className,
}: {
  readonly heldLevels: ReadonlyArray<number>;
  readonly targetLevel: number | null;
  readonly compact?: boolean;
  readonly className?: string;
}) => {
  const highestHeld = heldLevels.length > 0 ? Math.max(...heldLevels) : 0;
  return (
    <ol
      aria-label={`Skill level: ${highestHeld > 0 ? LEVEL_LABELS[highestHeld - 1] : 'In progress'}`}
      className={cn('grid grid-cols-4 gap-1.5', className)}
    >
      {[1, 2, 3, 4].map((level) => {
        const earned = level <= highestHeld;
        const isTarget = !earned && targetLevel === level;
        return (
          <li key={level} className="grid gap-1">
            <div
              className={cn(
                'h-2 rounded-full transition-[background-color,box-shadow] duration-180 ease-standard',
                barClass(earned, isTarget),
              )}
            />
            {!compact ? (
              <span
                className={cn(
                  'flex items-center gap-0.5 truncate text-sm leading-tight',
                  labelClass(earned, isTarget),
                )}
              >
                {earned ? (
                  <CheckIcon aria-hidden className="size-3.5 shrink-0 text-primary" />
                ) : null}
                <span className="truncate">{SHORT_LEVEL_LABELS[level - 1]}</span>
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
};

/**
 * Clean progress bar for milestone criteria (tabular-nums, Cobalt fill locking to success Emerald).
 */
export const ProgressBar = ({
  current,
  required,
  label,
  className,
}: {
  readonly current: number;
  readonly required: number;
  readonly label?: string;
  readonly className?: string;
}) => {
  const clamped = Math.min(current, required);
  const pct = required > 0 ? Math.round((clamped / required) * 100) : 100;
  const met = clamped >= required;
  return (
    <div className={cn('grid gap-1.5', className)}>
      {label ? (
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="text-ink-2">{label}</span>
          <span className="font-medium text-ink tabular">
            {clamped}/{required}
          </span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={required}
        className="h-2 w-full overflow-hidden rounded-full bg-sunken ring-1 ring-line"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width,background-color] duration-300 ease-standard',
            met ? 'bg-success' : 'bg-primary',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
