import { CompassIcon, TargetIcon, ZapIcon, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn.ts';

export type PlanTier = 'point_in_time' | 'tactical' | 'strategic';

export interface PlanTierMeta {
  readonly tier: PlanTier;
  readonly label: string;
  readonly shortLabel: string;
  readonly horizon: string;
  readonly tagline: string;
  readonly icon: LucideIcon;
  readonly railClass: string;
  readonly borderLeftClass: string;
  readonly borderTopClass: string;
  readonly textClass: string;
  readonly iconClass: string;
  readonly softBgClass: string;
  readonly ringClass: string;
}

/**
 * Redundant visual encoding for the 3 Development Plan tiers:
 * distinct hue + geometric icon + horizon label (never color alone).
 */
export const PLAN_TIER_META: Readonly<Record<PlanTier, PlanTierMeta>> = {
  point_in_time: {
    tier: 'point_in_time',
    label: 'Point-in-Time',
    shortLabel: 'Point-in-Time',
    horizon: '1 to 3 weeks',
    tagline: 'Focused sprint of 2 to 4 tasks on one targeted skill.',
    icon: ZapIcon,
    railClass: 'bg-tier-pit',
    borderLeftClass: 'border-l-tier-pit',
    borderTopClass: 'border-t-tier-pit',
    textClass: 'text-tier-pit-ink',
    iconClass: 'text-tier-pit',
    softBgClass: 'bg-tier-pit-soft',
    ringClass: 'ring-tier-pit/35',
  },
  tactical: {
    tier: 'tactical',
    label: 'Tactical',
    shortLabel: 'Tactical',
    horizon: '4 to 6 weeks',
    tagline: 'Primary and secondary skills measured by KPI lift and observations.',
    icon: TargetIcon,
    railClass: 'bg-tier-tactical',
    borderLeftClass: 'border-l-tier-tactical',
    borderTopClass: 'border-t-tier-tactical',
    textClass: 'text-tier-tactical-ink',
    iconClass: 'text-tier-tactical',
    softBgClass: 'bg-tier-tactical-soft',
    ringClass: 'ring-tier-tactical/35',
  },
  strategic: {
    tier: 'strategic',
    label: 'Strategic',
    shortLabel: 'Strategic',
    horizon: '3+ months',
    tagline: 'Build broader Attributes across skills and KPIs for your next role.',
    icon: CompassIcon,
    railClass: 'bg-tier-strategic',
    borderLeftClass: 'border-l-tier-strategic',
    borderTopClass: 'border-t-tier-strategic',
    textClass: 'text-tier-strategic-ink',
    iconClass: 'text-tier-strategic',
    softBgClass: 'bg-tier-strategic-soft',
    ringClass: 'ring-tier-strategic/35',
  },
};

export const PLAN_TIER_ORDER: ReadonlyArray<PlanTier> = ['point_in_time', 'tactical', 'strategic'];

export const PlanTierIcon = ({
  tier,
  className,
}: {
  readonly tier: PlanTier;
  readonly className?: string;
}) => {
  const meta = PLAN_TIER_META[tier];
  const Icon = meta.icon;
  return <Icon aria-hidden className={cn('size-4 shrink-0', meta.iconClass, className)} />;
};

export interface PlanTierBadgeProps {
  readonly tier: PlanTier;
  /** Optional custom horizon string (e.g. "2 weeks left"); pass `false` to omit horizon. */
  readonly horizon?: string | false;
  /**
   * `inline` (default): clean typographic presentation for cards & headers (no pill border).
   * `soft`: subtle tinted capsule strictly for dense table cells.
   * `compact`: icon + short label only.
   */
  readonly variant?: 'inline' | 'soft' | 'compact';
  readonly showIcon?: boolean;
  readonly className?: string;
}

export const PlanTierBadge = ({
  tier,
  horizon,
  variant = 'inline',
  showIcon = true,
  className,
}: PlanTierBadgeProps) => {
  const meta = PLAN_TIER_META[tier];
  const horizonText = horizon === false ? null : (horizon ?? meta.horizon);

  if (variant === 'soft') {
    return (
      <span
        className={cn(
          'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium whitespace-nowrap',
          meta.softBgClass,
          meta.textClass,
          className,
        )}
      >
        {showIcon ? <PlanTierIcon tier={tier} className="size-3.5" /> : null}
        <span>{meta.label}</span>
      </span>
    );
  }

  if (variant === 'compact') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 text-sm font-medium whitespace-nowrap',
          meta.textClass,
          className,
        )}
      >
        {showIcon ? <PlanTierIcon tier={tier} className="size-3.5" /> : null}
        <span>{meta.shortLabel}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex flex-wrap items-center gap-1.5 text-sm font-medium',
        meta.textClass,
        className,
      )}
    >
      {showIcon ? <PlanTierIcon tier={tier} className="size-4" /> : null}
      <span>{meta.label} plan</span>
      {horizonText ? <span className="font-normal text-ink-3">· {horizonText}</span> : null}
    </span>
  );
};
