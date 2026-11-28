import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from 'lucide-react';
import type * as React from 'react';
import { cn } from '../lib/cn.ts';

export type KpiDirection = 'higher_is_better' | 'lower_is_better' | 'increase' | 'decrease';
export type KpiStatus = 'not_started' | 'on_track' | 'at_risk' | 'achieved';

export interface KpiCheckpointPoint {
  readonly id?: string;
  readonly value: number;
  readonly recordedOn: string;
  readonly note?: string | null;
}

export interface KpiProgressRowProps {
  readonly name: string;
  readonly unit?: string;
  readonly baselineValue: number;
  readonly currentValue: number;
  readonly targetValue: number;
  readonly direction?: KpiDirection;
  /** 0 to 100; computed from baseline/current/target when omitted. */
  readonly progressPercent?: number;
  readonly status?: KpiStatus;
  /** Optional chronological checkpoints; renders an inline SVG sparkline from two or more readings. */
  readonly checkpoints?: ReadonlyArray<KpiCheckpointPoint>;
  /** Secondary context line (e.g. linked skill or plan title). */
  readonly subtitle?: string | undefined;
  /** Compact density for Home right-rail KPI snapshots. */
  readonly compact?: boolean;
  /** Optional interactive action slot (e.g. "Update" checkpoint popover trigger). */
  readonly action?: React.ReactNode;
  readonly className?: string;
}

const isLowerBetter = (direction: KpiDirection) =>
  direction === 'lower_is_better' || direction === 'decrease';

const formatMetric = (value: number, unit?: string) => {
  const num = Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1);
  if (!unit || unit === 'count' || unit === '#') return num;
  if (unit === '%') return `${num}%`;
  if (unit === '$') return `$${num}`;
  return `${num} ${unit}`;
};

const formatDelta = (delta: number, unit?: string) => {
  if (Math.abs(delta) < 0.001) return 'No change';
  const sign = delta > 0 ? '+' : '-';
  return `${sign}${formatMetric(Math.abs(delta), unit)}`;
};

const computePercent = (
  baseline: number,
  current: number,
  target: number,
  direction: KpiDirection,
) => {
  const span = isLowerBetter(direction) ? baseline - target : target - baseline;
  if (Math.abs(span) < 0.0001) {
    const met = isLowerBetter(direction) ? current <= target : current >= target;
    return met ? 100 : 0;
  }
  const gained = isLowerBetter(direction) ? baseline - current : current - baseline;
  return Math.max(0, Math.min(100, Math.round((gained / span) * 100)));
};

const inferStatus = (
  baseline: number,
  current: number,
  target: number,
  direction: KpiDirection,
  pct: number,
): KpiStatus => {
  const met = isLowerBetter(direction) ? current <= target : current >= target;
  if (met || pct >= 100) return 'achieved';
  if (Math.abs(current - baseline) < 0.0001) return 'not_started';
  const regressed = isLowerBetter(direction) ? current > baseline : current < baseline;
  if (regressed) return 'at_risk';
  return 'on_track';
};

const DeltaGlyph = ({ rawDelta }: { readonly rawDelta: number }) => {
  if (Math.abs(rawDelta) < 0.001) return <MinusIcon aria-hidden className="size-3.5 shrink-0" />;
  if (rawDelta > 0) return <ArrowUpRightIcon aria-hidden className="size-3.5 shrink-0" />;
  return <ArrowDownRightIcon aria-hidden className="size-3.5 shrink-0" />;
};

const resolveDeltaTone = (rawDelta: number, favorable: boolean) => {
  if (Math.abs(rawDelta) < 0.001) return 'text-ink-3';
  return favorable ? 'text-success-ink' : 'text-warning-ink';
};

const resolveSparkPoints = (
  baselineValue: number,
  checkpoints?: ReadonlyArray<KpiCheckpointPoint>,
): ReadonlyArray<number> => {
  if (!checkpoints || checkpoints.length === 0) return [];
  if (checkpoints.length >= 2) return checkpoints.map((c) => c.value);
  const first = checkpoints[0];
  return first ? [baselineValue, first.value] : [];
};

const STATUS_STYLE: Record<
  KpiStatus,
  { readonly bar: string; readonly delta: string; readonly label: string }
> = {
  achieved: { bar: 'bg-success', delta: 'text-success-ink', label: 'Target met' },
  on_track: { bar: 'bg-primary', delta: 'text-success-ink', label: 'On track' },
  at_risk: { bar: 'bg-warning', delta: 'text-warning-ink', label: 'Needs focus' },
  not_started: { bar: 'bg-line-strong', delta: 'text-ink-3', label: 'Baseline set' },
};

const KpiSparkline = ({
  points,
  achieved,
}: {
  readonly points: ReadonlyArray<number>;
  readonly achieved: boolean;
}) => {
  if (points.length < 2) return null;
  const w = 72;
  const h = 24;
  const pad = 3;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const coords = points.map((v, i) => ({
    x: pad + (i / (points.length - 1)) * (w - pad * 2),
    y: h - pad - ((v - min) / range) * (h - pad * 2),
  }));
  const d = coords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const last = coords.at(-1);
  if (!last) return null;
  const stroke = achieved ? 'var(--color-success)' : 'var(--color-primary)';

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path d={d} stroke={stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="2.75" fill={stroke} />
    </svg>
  );
};

/**
 * KpiProgressRow — crisp tabular-nums KPI tracker for Tactical & Strategic plans.
 * Shows current vs target, directional delta from baseline, smooth progress bar,
 * optional checkpoint sparkline, and an inline action slot for logging updates.
 */
export const KpiProgressRow = ({
  name,
  unit,
  baselineValue,
  currentValue,
  targetValue,
  direction = 'higher_is_better',
  progressPercent,
  status,
  checkpoints,
  subtitle,
  compact = false,
  action,
  className,
}: KpiProgressRowProps) => {
  const pct =
    progressPercent !== undefined
      ? Math.max(0, Math.min(100, Math.round(progressPercent)))
      : computePercent(baselineValue, currentValue, targetValue, direction);
  const resolvedStatus =
    status ?? inferStatus(baselineValue, currentValue, targetValue, direction, pct);
  const style = STATUS_STYLE[resolvedStatus];
  const rawDelta = currentValue - baselineValue;
  const favorable = isLowerBetter(direction) ? rawDelta < 0 : rawDelta > 0;
  const sparkPoints = resolveSparkPoints(baselineValue, checkpoints);

  return (
    <div className={cn('grid gap-2.5', compact ? 'py-2.5' : 'py-3.5', className)}>
      {/* Wraps in narrow columns so the name is never squeezed to a few letters. */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="grid min-w-36 flex-1 gap-0.5">
          <span className="line-clamp-2 text-body font-medium text-ink">{name}</span>
          {subtitle ? <span className="truncate text-sm text-ink-3">{subtitle}</span> : null}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-3">
          {!compact && sparkPoints.length >= 2 ? (
            <KpiSparkline points={sparkPoints} achieved={resolvedStatus === 'achieved'} />
          ) : null}
          <div className="text-right tabular">
            <span className="font-display text-heading leading-none font-semibold text-ink">
              {formatMetric(currentValue, unit)}
            </span>
            <span className="block text-sm text-ink-3">
              Target {formatMetric(targetValue, unit)}
            </span>
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={`${name}: ${formatMetric(currentValue, unit)} of ${formatMetric(targetValue, unit)}`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-sunken ring-1 ring-line"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-300 ease-standard',
            style.bar,
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular">
        <span
          className={cn(
            'inline-flex items-center gap-1 font-medium',
            resolveDeltaTone(rawDelta, favorable),
          )}
        >
          <DeltaGlyph rawDelta={rawDelta} />
          {formatDelta(rawDelta, unit)} from {formatMetric(baselineValue, unit)} baseline
        </span>
        <span className="text-ink-3">
          {style.label} · {pct}%
        </span>
      </div>
    </div>
  );
};
