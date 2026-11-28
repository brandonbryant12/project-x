import { ArrowUpRightIcon, CompassIcon } from 'lucide-react';
import type * as React from 'react';
import { cn } from '../lib/cn.ts';

export interface AttributeRollupBarProps {
  readonly name: string;
  readonly summary?: string;
  /** Aggregate readiness score from 0 to 100 derived purely from verified skill credit. */
  readonly readinessScore: number;
  readonly skillsMastered: number;
  readonly totalSkills: number;
  readonly averageLevel?: number;
  /** Optional 30-day readiness point gain (shown when > 0). */
  readonly recentDeltaPoints?: number;
  /** Optional target roles this Attribute unlocks (rendered in plain text, no pills). */
  readonly targetRoles?: ReadonlyArray<string>;
  readonly action?: React.ReactNode;
  /** Optional constituent skill rows rendered below a crisp hairline. */
  readonly children?: React.ReactNode;
  readonly className?: string;
}

/**
 * AttributeRollupBar — visualizes how multiple Skills roll up into a broader
 * firm Attribute (Strategic plans & Skills/Attributes map).
 */
export const AttributeRollupBar = ({
  name,
  summary,
  readinessScore,
  skillsMastered,
  totalSkills,
  averageLevel,
  recentDeltaPoints = 0,
  targetRoles,
  action,
  children,
  className,
}: AttributeRollupBarProps) => {
  const clamped = Math.max(0, Math.min(100, Math.round(readinessScore)));
  return (
    <div className={cn('grid gap-4', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-control bg-tier-strategic-soft text-tier-strategic-ink"
          >
            <CompassIcon className="size-4.5" />
          </span>
          <div className="grid min-w-0 gap-0.5">
            <h3 className="font-display text-heading font-semibold text-ink">{name}</h3>
            {summary ? <p className="max-w-2xl text-body text-ink-2">{summary}</p> : null}
            {targetRoles && targetRoles.length > 0 ? (
              <p className="text-sm text-ink-3">Supports: {targetRoles.join(', ')}</p>
            ) : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm tabular">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="font-medium text-ink">
              {skillsMastered} of {totalSkills} {totalSkills === 1 ? 'skill' : 'skills'} at target
            </span>
            {averageLevel !== undefined && averageLevel > 0 ? (
              <span className="text-ink-3">Avg. level {averageLevel.toFixed(1)}</span>
            ) : null}
          </div>
          <div className="flex items-baseline gap-2">
            {recentDeltaPoints > 0 ? (
              <span className="inline-flex items-center gap-0.5 font-medium text-tier-strategic-ink">
                <ArrowUpRightIcon aria-hidden className="size-3.5" />+{recentDeltaPoints} pts (30d)
              </span>
            ) : null}
            <span className="font-display text-body font-semibold text-ink">
              {clamped}% readiness
            </span>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label={`${name} readiness: ${clamped}%`}
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 w-full overflow-hidden rounded-full bg-sunken ring-1 ring-line"
        >
          <div
            className="h-full rounded-full bg-tier-strategic transition-[width] duration-300 ease-standard"
            style={{ width: `${clamped}%` }}
          />
        </div>
      </div>

      {children ? <div className="border-t border-line pt-3">{children}</div> : null}
    </div>
  );
};
