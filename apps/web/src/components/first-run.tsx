import type { HomeView, PersonSummary } from '@repo/api';
import { Button, Card, cn, PLAN_TIER_META, PLAN_TIER_ORDER, PlanTierIcon } from '@repo/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, MessageSquarePlusIcon } from 'lucide-react';

const first = (p: PersonSummary) => p.displayName.split(' ')[0] ?? p.displayName;

/**
 * Self-explanatory onboarding card inviting users without active plans
 * to launch a Point-in-Time, Tactical, or Strategic development plan.
 */
export const FirstRunStep = ({
  leader,
  coaches,
}: {
  readonly leader: PersonSummary | null;
  readonly coaches: ReadonlyArray<PersonSummary>;
  readonly onStart?: () => void;
}) => {
  const coach = coaches[0];
  const people = [
    coach ? `${first(coach)} (your coach)` : null,
    leader ? `${first(leader)} (your leader)` : null,
  ].filter(Boolean);

  return (
    <Card className="grid gap-6 p-6">
      <div className="grid gap-1.5">
        <h2 className="font-display text-heading font-semibold text-ink">
          Start your first development plan
        </h2>
        <p className="max-w-2xl text-body text-ink-2">
          Choose the time horizon that fits your goals right now.
          {people.length > 0
            ? ` ${people.join(' and ')} can observe your real client work and share feedback directly on your plan.`
            : ' Track concrete tasks, measurable KPIs, and real coaching feedback in one place.'}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {PLAN_TIER_ORDER.map((tier) => {
          const meta = PLAN_TIER_META[tier];
          return (
            <Link
              key={tier}
              to={`/plans/new?tier=${tier}` as '/'}
              className={cn(
                'group flex flex-col justify-between gap-4 rounded-card border border-line border-t-[3px] bg-surface p-4 transition-[border-color,box-shadow,transform] duration-180 ease-standard hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card-hover',
                meta.borderTopClass,
              )}
            >
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 text-body font-semibold',
                      meta.textClass,
                    )}
                  >
                    <PlanTierIcon tier={tier} />
                    {meta.label}
                  </span>
                  <span className="text-sm text-ink-3">{meta.horizon}</span>
                </div>
                <p className="text-sm text-ink-2">{meta.tagline}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-primary-ink group-hover:underline">
                Start {meta.label.toLowerCase()} plan{' '}
                <ArrowRightIcon className="size-3.5 transition-transform duration-160 ease-standard group-hover:translate-x-0.5" />
              </span>
            </Link>
          );
        })}
      </div>
    </Card>
  );
};

/** First run for a leader or coach with an empty queue. */
export const ObserverFirstRun = () => (
  <Card className="grid gap-4 p-6">
    <div className="grid gap-1.5">
      <h2 className="font-display text-heading font-semibold text-ink">
        Share feedback from a recent client conversation
      </h2>
      <p className="max-w-2xl text-body text-ink-2">
        Capture specific coaching notes after a live meeting, recording review, or debrief. It takes
        under a minute and counts directly toward your advisor's skill and attribute milestones.
      </p>
    </div>
    <div>
      <Button variant="primary" asChild>
        <Link to="/observations/new">
          <MessageSquarePlusIcon /> Give feedback
        </Link>
      </Button>
    </div>
  </Card>
);

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Program health snapshot for program owners (ADR 0021: aggregate counts only, no names). */
export const ProgramHealthCard = ({
  health,
}: {
  readonly health: NonNullable<HomeView['programHealth']>;
}) => (
  <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
    <div className="grid gap-1">
      <h2 className="font-display text-heading font-semibold text-ink">Program health</h2>
      <p className="max-w-2xl text-body text-ink-2">
        {count(health.withPlan, 'person has', 'people have')} an active development plan, and{' '}
        {health.observedRecently === null
          ? `fewer than ${health.minimumCell} were`
          : `${health.observedRecently} ${health.observedRecently === 1 ? 'was' : 'were'}`}{' '}
        observed in the last six weeks.
      </p>
    </div>
    <Button variant="secondary" asChild>
      <Link to={'/program' as '/'}>View adoption report</Link>
    </Button>
  </Card>
);
