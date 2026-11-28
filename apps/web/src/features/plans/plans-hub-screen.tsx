import type { DevelopmentView } from '@repo/api';
import {
  Button,
  Card,
  EmptyState,
  PLAN_TIER_META,
  PLAN_TIER_ORDER,
  PlanTierBadge,
  PlanTierIcon,
  SegmentedControl,
  SegmentedItem,
  StatusPill,
} from '@repo/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { FirstRunStep } from '@/components/first-run.tsx';
import { Page, PageHeader } from '@/components/page.tsx';
import { formatDate } from '@/lib/format.ts';
import { PLAN_STATUS } from '@/lib/lifecycle-presentation.ts';
import { PlanCard } from './plan-card.tsx';

type HubFilter = 'all' | 'point_in_time' | 'tactical' | 'strategic' | 'completed';

const filterPlans = (plans: DevelopmentView['activePlans'], filter: HubFilter) => {
  if (filter === 'all') return plans;
  if (filter === 'completed') return [];
  return plans.filter((p) => p.tier === filter);
};

const ActivePlansSection = ({
  filter,
  plans,
}: {
  readonly filter: Exclude<HubFilter, 'completed'>;
  readonly plans: DevelopmentView['activePlans'];
}) => {
  if (plans.length > 0) {
    return (
      <div className="grid gap-4">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} showActionsMenu />
        ))}
      </div>
    );
  }
  const tierLabel = filter === 'all' ? null : PLAN_TIER_META[filter].label;
  return (
    <EmptyState
      title={tierLabel ? `No active ${tierLabel} plan` : 'No active plans right now'}
      action={
        <Button variant="primary" asChild>
          <Link to={(filter === 'all' ? '/plans/new' : `/plans/new?tier=${filter}`) as '/'}>
            <PlusIcon /> Start {tierLabel ? `a ${tierLabel} plan` : 'a plan'}
          </Link>
        </Button>
      }
    >
      {filter === 'all'
        ? 'Start a Point-in-Time sprint, Tactical KPI plan, or Strategic attribute plan to organize your next growth push.'
        : PLAN_TIER_META[filter].tagline}
    </EmptyState>
  );
};

/**
 * Plans Hub (`/plans`): manages all active and past Development Plans across
 * Point-in-Time (1-3w), Tactical (4-6w), and Strategic (3+m) tiers.
 */
export const PlansHubScreen = ({ development }: { readonly development: DevelopmentView }) => {
  const [filter, setFilter] = useState<HubFilter>('all');

  const activePlans = development.activePlans;
  const pastPlans = development.pastPlans;
  const filteredActive = filterPlans(activePlans, filter);
  const showPast = filter === 'completed' || (filter === 'all' && pastPlans.length > 0);

  return (
    <Page>
      <PageHeader
        title="Development plans"
        description="Balance short Point-in-Time sprints, KPI-driven Tactical plans, and multi-month Strategic attribute growth."
        actions={
          <Button variant="primary" asChild>
            <Link to={'/plans/new' as '/'}>
              <PlusIcon /> New plan
            </Link>
          </Button>
        }
      />

      {activePlans.length === 0 && pastPlans.length === 0 ? (
        <FirstRunStep leader={null} coaches={[]} />
      ) : (
        <div className="grid gap-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-2 tabular">
              {PLAN_TIER_ORDER.map((tier) => {
                const count = development.summary.activeByTier[tier];
                return (
                  <span key={tier} className="inline-flex items-center gap-1.5">
                    <PlanTierIcon tier={tier} className="size-4" />
                    <span className="font-medium text-ink">{count}</span>
                    <span>{PLAN_TIER_META[tier].label}</span>
                  </span>
                );
              })}
              <span className="text-ink-3">
                {development.summary.tasksDone}/{development.summary.tasksTotal} tasks done
              </span>
              {development.summary.totalKpis > 0 ? (
                <span className="text-ink-3">
                  {development.summary.kpisOnTrackOrAchieved}/{development.summary.totalKpis} KPIs
                  on track
                </span>
              ) : null}
            </div>

            <SegmentedControl
              type="single"
              value={filter}
              onValueChange={(v) => v && setFilter(v as HubFilter)}
              aria-label="Filter plans by tier or status"
              className="w-fit flex-wrap"
            >
              <SegmentedItem value="all">All ({activePlans.length})</SegmentedItem>
              <SegmentedItem value="point_in_time">Point-in-Time</SegmentedItem>
              <SegmentedItem value="tactical">Tactical</SegmentedItem>
              <SegmentedItem value="strategic">Strategic</SegmentedItem>
              {pastPlans.length > 0 ? (
                <SegmentedItem value="completed">History ({pastPlans.length})</SegmentedItem>
              ) : null}
            </SegmentedControl>
          </div>

          {filter !== 'completed' ? (
            <ActivePlansSection filter={filter} plans={filteredActive} />
          ) : null}

          {showPast && pastPlans.length > 0 ? (
            <section className="mt-4 grid gap-3" aria-labelledby="past-plans-heading">
              <h2
                id="past-plans-heading"
                className="font-display text-heading font-semibold text-ink"
              >
                Completed and past plans
              </h2>
              <Card>
                <ul className="divide-y divide-line">
                  {pastPlans.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/plans/${p.id}` as '/'}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors duration-160 hover:bg-sunken/70"
                      >
                        <div className="grid min-w-0 gap-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <PlanTierBadge tier={p.tier} horizon={false} />
                            <StatusPill {...PLAN_STATUS[p.status]} />
                          </div>
                          <span className="truncate text-body font-medium text-ink">{p.title}</span>
                          <span className="text-sm text-ink-3 tabular">
                            {formatDate(p.periodStart)} to {formatDate(p.periodEnd)}
                            {p.targetRole ? ` · Target role: ${p.targetRole}` : ''}
                          </span>
                        </div>
                        <ArrowRightIcon className="size-4 shrink-0 text-ink-3" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ) : null}
        </div>
      )}
    </Page>
  );
};
