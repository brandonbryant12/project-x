import type { AdoptionView } from '@repo/api';
import { Card, PLAN_TIER_ORDER, PlanTierBadge, SectionLabel } from '@repo/ui';
import { formatDate } from '@/lib/format.ts';

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** A suppressed figure: fewer people than the minimum cell size, so no number is shown (ADR 0021). */
const Suppressed = ({ min }: { readonly min: number }) => (
  <span className="text-sm font-normal text-ink-3">Fewer than {min}</span>
);

const Measure = ({
  label,
  hint,
  children,
}: {
  readonly label: string;
  readonly hint: string;
  readonly children: React.ReactNode;
}) => (
  <div className="grid gap-1 py-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-baseline sm:gap-6">
    <dt className="grid gap-0.5">
      <span className="text-body font-medium text-ink">{label}</span>
      <span className="text-sm text-ink-3">{hint}</span>
    </dt>
    <dd className="font-display text-heading font-semibold text-ink tabular sm:text-right">
      {children}
    </dd>
  </div>
);

/**
 * Aggregate adoption panel (ADR 0021): four core measures plus active plans by
 * tier, strictly aggregate with minimum cell suppression. Never names anyone.
 */
export const AdoptionPanel = ({ data }: { readonly data: AdoptionView }) => {
  const min = data.minimumCell;

  return (
    <div className="grid max-w-[780px] gap-8">
      <p className="text-body text-ink-2">
        Whole-firm aggregates as of {formatDate(data.asOf, { year: 'numeric' })}. Any figure drawn
        from fewer than {min} people is withheld. Nothing here names anyone.
      </p>

      <section className="grid gap-3" aria-labelledby="adoption-core">
        <SectionLabel id="adoption-core">Core adoption metrics</SectionLabel>
        <Card className="px-5">
          <dl className="divide-y divide-line">
            <Measure
              label="People with a plan"
              hint="At least one active or paused development plan"
            >
              {data.withPlan}
            </Measure>
            <Measure
              label="Observed in the last 6 weeks"
              hint="People with a plan whose work someone observed and signed"
            >
              {data.observedRecently === null ? (
                <Suppressed min={min} />
              ) : (
                <>
                  {data.observedRecently}
                  {data.withPlan > 0 ? (
                    <span className="font-sans text-body font-normal text-ink-3">
                      {' '}
                      · {pct(data.observedRecently / data.withPlan)}
                    </span>
                  ) : null}
                </>
              )}
            </Measure>
            <Measure
              label="Median days to sign"
              hint="From logging the work to the signature, over the last four weeks"
            >
              {data.medianDaysToSign === null ? (
                <Suppressed min={min} />
              ) : (
                `${data.medianDaysToSign} ${data.medianDaysToSign === 1 ? 'day' : 'days'}`
              )}
            </Measure>
            <Measure
              label="Requests that expired"
              hint="Closed without a signature, over the last four weeks"
            >
              {data.expiryRate === null ? <Suppressed min={min} /> : pct(data.expiryRate)}
            </Measure>
          </dl>
        </Card>
      </section>

      <section className="grid gap-3" aria-labelledby="adoption-tiers">
        <SectionLabel id="adoption-tiers">Active and paused plans by tier</SectionLabel>
        <Card className="px-5">
          <dl className="divide-y divide-line">
            {PLAN_TIER_ORDER.map((tier) => {
              const count = data.plansByTier[tier];
              return (
                <div
                  key={tier}
                  className="grid gap-1 py-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-baseline sm:gap-6"
                >
                  <dt>
                    <PlanTierBadge tier={tier} />
                  </dt>
                  <dd className="font-display text-heading font-semibold text-ink tabular sm:text-right">
                    {count === null ? (
                      <Suppressed min={min} />
                    ) : (
                      `${count} ${count === 1 ? 'plan' : 'plans'}`
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Card>
      </section>
    </div>
  );
};
