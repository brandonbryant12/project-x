import type { Persona } from '@repo/api';
import {
  BrandLockup,
  Button,
  Card,
  KpiProgressRow,
  PersonChip,
  PlanTierBadge,
  SegmentedControl,
  SegmentedItem,
  Separator,
  Skeleton,
} from '@repo/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Schema } from 'effect';
import { ArrowRightIcon } from 'lucide-react';
import { useState } from 'react';
import { call, describeError, queryOptions } from '@/lib/api.ts';
import { entraStartHref, safeReturnPath } from '@/lib/return-to.ts';

type RoleFilter = 'all' | 'advisor' | 'coach_leader' | 'program';

const classifyRole = (summary: string): Exclude<RoleFilter, 'all'> => {
  const s = summary.toLowerCase();
  if (s.includes('admin') || s.includes('program') || s.includes('head of')) {
    return 'program';
  }
  if (s.includes('coach') || s.includes('leader') || s.includes('director')) {
    return 'coach_leader';
  }
  return 'advisor';
};

const SignIn = () => {
  const { next } = Route.useSearch();
  const personas = useQuery({ ...queryOptions('auth', 'devPersonas', undefined), retry: false });
  const [pending, setPending] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [error, setError] = useState<string | null>(null);

  const allPersonas = personas.data ?? [];
  const filteredPersonas =
    roleFilter === 'all'
      ? allPersonas
      : allPersonas.filter((p) => classifyRole(p.summary) === roleFilter);

  const signInAs = async (persona: Persona) => {
    setPending(persona.person.id);
    setError(null);
    try {
      await call('auth', 'devSignIn', { payload: { personId: persona.person.id } });
      window.location.assign(safeReturnPath(next));
    } catch (e) {
      setError(describeError(e));
      setPending(null);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10 md:px-8">
      <div className="grid w-full max-w-5xl gap-10 lg:grid-cols-[1.08fr_1fr] lg:items-center lg:gap-14">
        <div className="grid gap-6">
          <BrandLockup size="lg" />
          <div className="grid gap-3">
            <h1 className="font-display text-[2rem] leading-[1.15] font-bold tracking-[-0.03em] text-ink md:text-[2.5rem]">
              Turn real client work into lasting advisory craft
            </h1>
            <p className="max-w-lg text-body text-ink-2">
              Plan focused sprints, track measurable KPIs, and capture verified coaching feedback
              that builds firm-wide attributes over time.
            </p>
          </div>

          <Card className="grid gap-4 border-l-4 border-l-tier-tactical p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PlanTierBadge tier="tactical" horizon="4 to 6 weeks" />
              <span className="text-sm text-ink-3 tabular">Sample active plan</span>
            </div>
            <div className="grid gap-1">
              <p className="font-display text-heading font-semibold text-ink">
                Elevate retirement discovery conversion
              </p>
              <p className="text-sm text-ink-2">
                Primary: Client discovery · Secondary: Needs analysis, Financial storytelling
              </p>
            </div>
            <div className="border-t border-line pt-1">
              <KpiProgressRow
                name="Discovery-to-plan conversion"
                unit="%"
                baselineValue={42}
                currentValue={56}
                targetValue={65}
                checkpoints={[
                  { value: 42, recordedOn: '2026-10-15' },
                  { value: 49, recordedOn: '2026-10-29' },
                  { value: 56, recordedOn: '2026-11-12' },
                ]}
              />
            </div>
          </Card>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-2">
            <PlanTierBadge tier="point_in_time" variant="compact" />
            <PlanTierBadge tier="tactical" variant="compact" />
            <PlanTierBadge tier="strategic" variant="compact" />
          </div>
        </div>

        <Card className="grid gap-5 p-6">
          <div className="grid gap-1">
            <h2 className="font-display text-heading font-semibold text-ink">Sign in</h2>
            <p className="text-body text-ink-2">
              Continue with your firm account, or launch a demo workspace role below.
            </p>
          </div>
          <Button asChild variant="primary" size="lg">
            <a href={entraStartHref(next)}>Continue with Microsoft</a>
          </Button>
          {personas.isSuccess && allPersonas.length > 0 ? (
            <>
              <div className="flex items-center gap-3">
                <Separator className="flex-1" />
                <span className="text-sm text-ink-3">Demo workspace</span>
                <Separator className="flex-1" />
              </div>
              <SegmentedControl
                type="single"
                value={roleFilter}
                onValueChange={(v) => v && setRoleFilter(v as RoleFilter)}
                aria-label="Filter demo personas by role"
                className="w-full"
              >
                <SegmentedItem value="all" className="flex-1">
                  All
                </SegmentedItem>
                <SegmentedItem value="advisor" className="flex-1">
                  Advisors
                </SegmentedItem>
                <SegmentedItem value="coach_leader" className="flex-1">
                  Coaches
                </SegmentedItem>
                <SegmentedItem value="program" className="flex-1">
                  Program
                </SegmentedItem>
              </SegmentedControl>
              <ul
                className="grid max-h-[340px] divide-y divide-line overflow-y-auto"
                aria-label="Sign in as a demo person"
              >
                {filteredPersonas.map((p) => (
                  <li key={p.person.id}>
                    <button
                      type="button"
                      disabled={pending !== null}
                      onClick={() => void signInAs(p)}
                      className="group flex w-full cursor-pointer items-center justify-between gap-3 px-2 py-2.5 text-left transition-[background-color] duration-160 ease-standard hover:bg-sunken disabled:opacity-60"
                    >
                      <PersonChip person={p.person} subtitle={p.summary} />
                      {pending === p.person.id ? (
                        <span className="shrink-0 text-sm text-ink-3">Signing in...</span>
                      ) : (
                        <ArrowRightIcon className="size-4 shrink-0 text-ink-3 transition-transform duration-160 ease-standard group-hover:translate-x-0.5 group-hover:text-primary" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {personas.isPending ? <Skeleton className="h-44" /> : null}
          {error ? (
            <p role="alert" className="text-body text-danger-ink">
              {error}
            </p>
          ) : null}
        </Card>
      </div>
    </main>
  );
};

export const Route = createFileRoute('/sign-in')({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({ next: Schema.optional(Schema.String) }),
  ),
  component: SignIn,
});
