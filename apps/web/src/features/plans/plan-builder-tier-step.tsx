import type { PlanBlueprint } from '@repo/api';
import type { PlanTier } from '@repo/domain';
import { Button, cn, PLAN_TIER_META, PLAN_TIER_ORDER, PlanTierIcon } from '@repo/ui';
import { ArrowRightIcon, CheckIcon, SparklesIcon } from 'lucide-react';

const TIER_BULLETS: Record<PlanTier, ReadonlyArray<string>> = {
  point_in_time: [
    '1 targeted skill to sharpen right now',
    '2 to 4 concrete tasks over 1 to 3 weeks',
    'Ideal before a key client review or to close a badge',
  ],
  tactical: [
    '1 primary skill plus up to 2 supporting skills',
    '1 to 3 measurable KPIs with baseline and target',
    'Structured tasks and observations over 4 to 6 weeks',
  ],
  strategic: [
    '1 to 2 firm Attributes spanning multiple skills',
    'Target role or deep expertise milestone',
    'Long-horizon KPI trajectory over 3+ months',
  ],
};

const TierCard = ({
  tier,
  selected,
  onSelect,
}: {
  readonly tier: PlanTier;
  readonly selected: boolean;
  readonly onSelect: () => void;
}) => {
  const m = PLAN_TIER_META[tier];
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex cursor-pointer flex-col justify-between gap-5 rounded-card border border-t-4 bg-surface p-5 text-left transition-[border-color,box-shadow,transform] duration-180 ease-standard hover:-translate-y-0.5 hover:shadow-card-hover',
        m.borderTopClass,
        selected ? cn('border-line-strong shadow-card-hover ring-2', m.ringClass) : 'border-line',
      )}
    >
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-2 font-display text-heading font-semibold',
              m.textClass,
            )}
          >
            <PlanTierIcon tier={tier} className="size-5" />
            {m.label}
          </span>
          {selected ? <CheckIcon className={cn('size-5', m.iconClass)} /> : null}
        </div>
        <p className="text-sm font-medium text-ink-3">{m.horizon}</p>
        <p className="text-body text-ink-2">{m.tagline}</p>
        <ul className="grid gap-1.5 border-t border-line pt-3 text-body text-ink-2">
          {TIER_BULLETS[tier].map((bullet) => (
            <li key={bullet} className="flex items-start gap-2 text-sm">
              <span
                aria-hidden
                className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', m.railClass)}
              />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      </div>
    </button>
  );
};

const BlueprintPicker = ({
  tier,
  blueprints,
  onApply,
}: {
  readonly tier: PlanTier;
  readonly blueprints: ReadonlyArray<PlanBlueprint>;
  readonly onApply: (bp: PlanBlueprint) => void;
}) => {
  if (blueprints.length === 0) return null;
  return (
    <section className="grid gap-3" aria-labelledby="blueprints-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="blueprints-heading" className="font-display text-heading font-semibold text-ink">
          Start faster with a {PLAN_TIER_META[tier].label} blueprint
        </h2>
        <span className="text-sm text-ink-3">Pre-fills skills, KPIs, and starter tasks</span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {blueprints.map((bp) => (
          <button
            key={bp.id}
            type="button"
            onClick={() => onApply(bp)}
            className="group flex cursor-pointer flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4 text-left transition-[border-color,box-shadow] duration-160 ease-standard hover:border-line-strong hover:shadow-card-hover"
          >
            <div className="grid gap-1.5">
              <span className="text-body font-semibold text-ink group-hover:text-primary-ink">
                {bp.title}
              </span>
              <p className="text-sm text-ink-2">{bp.intent}</p>
            </div>
            <span className="inline-flex items-center justify-between border-t border-line pt-2.5 text-sm text-ink-3 tabular">
              <span>
                {bp.skills.length} {bp.skills.length === 1 ? 'skill' : 'skills'} ·{' '}
                {bp.starterTasks.length} tasks
                {bp.starterKpis.length > 0 ? ` · ${bp.starterKpis.length} KPIs` : ''}
              </span>
              <SparklesIcon className="size-3.5 text-primary" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};

/** Step 1: pick the plan's horizon, optionally starting from a blueprint for that tier. */
export const TierStep = ({
  tier,
  blueprints,
  onSelectTier,
  onApplyBlueprint,
  onContinue,
}: {
  readonly tier: PlanTier;
  readonly blueprints: ReadonlyArray<PlanBlueprint>;
  readonly onSelectTier: (tier: PlanTier) => void;
  readonly onApplyBlueprint: (bp: PlanBlueprint) => void;
  readonly onContinue: () => void;
}) => (
  <div className="grid gap-8">
    <div className="grid gap-4 md:grid-cols-3">
      {PLAN_TIER_ORDER.map((t) => (
        <TierCard key={t} tier={t} selected={tier === t} onSelect={() => onSelectTier(t)} />
      ))}
    </div>

    <BlueprintPicker
      tier={tier}
      blueprints={blueprints.filter((b) => b.tier === tier)}
      onApply={onApplyBlueprint}
    />

    <div className="flex justify-end border-t border-line pt-5">
      <Button variant="primary" onClick={onContinue}>
        Continue with {PLAN_TIER_META[tier].label} plan <ArrowRightIcon />
      </Button>
    </div>
  </div>
);
