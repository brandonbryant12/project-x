import { CheckIcon } from 'lucide-react';
import { cn } from '../lib/cn.ts';
import { LEVEL_LABELS } from './rating.tsx';

export const SHORT_SKILL_LEVELS = ['Learning', 'With support', 'Independent', 'Teaching'] as const;

export interface SkillLevelTrackProps {
  /** Earned badge levels (e.g. `[1, 2]`) OR supply `currentLevel` directly. */
  readonly heldLevels?: ReadonlyArray<number>;
  /** Highest currently earned level (0 to 4). Overrides `heldLevels` when provided. */
  readonly currentLevel?: number;
  /** Plan or next target level (1 to 4). */
  readonly targetLevel?: number | null;
  /** Observations completed toward the next unlockable level. */
  readonly currentObservations?: number;
  /** Observations required for the next unlockable level. */
  readonly requiredObservations?: number;
  /** Optional custom status text; auto-generated when omitted. */
  readonly progressLabel?: string;
  /** Compact single-row mode for dense lists while preserving >= 13px legibility. */
  readonly compact?: boolean;
  readonly className?: string;
}

const buildProgressText = (
  highest: number,
  targetLevel: number | null,
  currentObs: number,
  requiredObs: number,
) => {
  if (highest >= 4) return 'All 4 levels earned';
  const nextLevel = Math.min(4, Math.max(highest + 1, targetLevel ?? highest + 1));
  const nextName = SHORT_SKILL_LEVELS[nextLevel - 1] ?? `Level ${nextLevel}`;
  if (requiredObs > 0) {
    const remaining = Math.max(0, requiredObs - currentObs);
    if (remaining === 0) return `Ready for ${nextName}`;
    if (remaining === 1) return `1 more observation to ${nextName}`;
    return `${currentObs} of ${requiredObs} observations to ${nextName}`;
  }
  if (targetLevel && targetLevel > highest) {
    return `Target: ${SHORT_SKILL_LEVELS[targetLevel - 1]}`;
  }
  if (highest > 0) {
    return `Current: ${SHORT_SKILL_LEVELS[highest - 1]}`;
  }
  return 'Not yet observed';
};

const resolveHighestLevel = (
  currentLevel: number | undefined,
  heldLevels: ReadonlyArray<number>,
) => {
  if (currentLevel !== undefined) return Math.max(0, Math.min(4, currentLevel));
  if (heldLevels.length > 0) return Math.max(0, Math.min(4, Math.max(...heldLevels)));
  return 0;
};

const summaryToneClass = (highest: number, almostThere: boolean) => {
  if (highest >= 4) return 'text-success-ink';
  if (almostThere) return 'text-primary-ink';
  return 'text-ink-2';
};

const stepTrackClass = (earned: boolean, isTarget: boolean) => {
  if (earned) return 'bg-primary';
  if (isTarget) return 'bg-primary-soft ring-1 ring-primary/35';
  return 'bg-sunken ring-1 ring-line';
};

const stepLabelClass = (earned: boolean, isTargetOrActive: boolean) => {
  if (earned) return 'font-medium text-ink';
  if (isTargetOrActive) return 'font-medium text-primary-ink';
  return 'text-ink-3';
};

/**
 * SkillLevelTrack — the single unified skill progress visualization across
 * Coaching Catalyst. Four crisp plain-English steps (Learning, With support,
 * Independent, Teaching) showing earned levels, live observation fill toward
 * the next milestone, and target level.
 */
export const SkillLevelTrack = ({
  heldLevels = [],
  currentLevel,
  targetLevel = null,
  currentObservations = 0,
  requiredObservations = 0,
  progressLabel,
  compact = false,
  className,
}: SkillLevelTrackProps) => {
  const highest = resolveHighestLevel(currentLevel, heldLevels);
  const activeStep = highest < 4 ? highest + 1 : null;
  const activeRatio =
    requiredObservations > 0
      ? Math.max(0, Math.min(1, currentObservations / requiredObservations))
      : 0;
  const almostThere =
    requiredObservations > 0 && requiredObservations - currentObservations === 1 && highest < 4;

  const summary =
    progressLabel ??
    buildProgressText(highest, targetLevel, currentObservations, requiredObservations);

  return (
    <div className={cn('grid gap-2', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
        <span className={cn('font-medium', summaryToneClass(highest, almostThere))}>{summary}</span>
        {highest > 0 ? <span className="text-ink-3 tabular">Level {highest} of 4</span> : null}
      </div>

      <ol
        aria-label={`Skill level: ${highest > 0 ? LEVEL_LABELS[highest - 1] : 'Not yet earned'}. ${summary}`}
        className="grid grid-cols-4 gap-1.5"
      >
        {[1, 2, 3, 4].map((step) => {
          const earned = step <= highest;
          const isActive = step === activeStep && activeRatio > 0;
          const isTarget = !earned && targetLevel === step;
          return (
            <li key={step} className="grid gap-1.5">
              <div
                className={cn(
                  'relative h-2 overflow-hidden rounded-full',
                  stepTrackClass(earned, isTarget),
                )}
              >
                {isActive ? (
                  <div
                    className="h-full rounded-full bg-primary/70 transition-[width] duration-300 ease-standard"
                    style={{ width: `${Math.max(18, Math.round(activeRatio * 100))}%` }}
                  />
                ) : null}
              </div>
              {!compact ? (
                <span
                  className={cn(
                    'flex items-center gap-1 truncate text-sm leading-tight',
                    stepLabelClass(earned, isTarget || isActive),
                  )}
                >
                  {earned ? (
                    <CheckIcon aria-hidden className="size-3.5 shrink-0 text-primary" />
                  ) : null}
                  <span className="truncate">{SHORT_SKILL_LEVELS[step - 1]}</span>
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
