import type { PlanBlueprint } from '@repo/api';
import { validatePlanTierComposition, type IsoDate, type PlanTier } from '@repo/domain';
import { cn, PLAN_TIER_META, toast } from '@repo/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeftIcon, CheckIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Page } from '@/components/page.tsx';
import { queryOptions, useApiMutation } from '@/lib/api.ts';
import { ScopeStep } from './plan-builder-scope-step.tsx';
import { TasksStep } from './plan-builder-tasks-step.tsx';
import { TierStep } from './plan-builder-tier-step.tsx';
import {
  createPlanPayload,
  draftFromBlueprint,
  initialDraft,
  namedKpis,
  suggestedTitle,
  switchTier,
  type PlanDraft,
  type UpdateDraft,
} from './plan-draft.ts';

const stepButtonClass = (active: boolean, done: boolean) => {
  if (active) return 'bg-primary-soft text-primary-ink';
  if (done) return 'text-ink hover:bg-sunken';
  return 'text-ink-3 hover:bg-sunken hover:text-ink-2';
};

const stepBadgeClass = (active: boolean, done: boolean) => {
  if (active) return 'bg-primary text-primary-fg';
  if (done) return 'bg-success text-primary-fg';
  return 'bg-sunken text-ink-3';
};

const StepHeader = ({
  step,
  onStep,
}: {
  readonly step: 1 | 2 | 3;
  readonly onStep: (s: 1 | 2 | 3) => void;
}) => {
  const steps = [
    { num: 1 as const, label: 'Plan type' },
    { num: 2 as const, label: 'Scope & KPIs' },
    { num: 3 as const, label: 'Tasks & launch' },
  ];
  return (
    <nav aria-label="Plan creation steps" className="flex flex-wrap items-center gap-2">
      {steps.map((s, idx) => {
        const active = step === s.num;
        const done = step > s.num;
        return (
          <div key={s.num} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onStep(s.num)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-control px-3 py-1.5 text-sm font-medium transition-[background-color,color] duration-160 ease-standard',
                stepButtonClass(active, done),
              )}
            >
              <span
                className={cn(
                  'grid size-5 place-items-center rounded-full text-xs font-semibold tabular',
                  stepBadgeClass(active, done),
                )}
              >
                {done ? <CheckIcon className="size-3" /> : s.num}
              </span>
              {s.label}
            </button>
            {idx < steps.length - 1 ? <span className="text-line-strong">/</span> : null}
          </div>
        );
      })}
    </nav>
  );
};

export interface PlanBuilderProps {
  readonly initialTier?: PlanTier | undefined;
  readonly initialSkillId?: string | undefined;
  readonly initialAttributeId?: string | undefined;
}

/**
 * Guided 3-Tier Plan Builder (`/plans/new`):
 * Step 1: Visual 3-card tier selector (Point-in-Time / Tactical / Strategic) + starter blueprints.
 * Step 2: Dynamically tailored skill, attribute, target role, and KPI configuration.
 * Step 3: Starter tasks checklist + atomic POST /plans submission.
 */
export const PlanBuilderScreen = ({
  initialTier,
  initialSkillId,
  initialAttributeId,
}: PlanBuilderProps) => {
  const navigate = useNavigate();
  const skillsQuery = useQuery(queryOptions('catalog', 'skills', { query: {} }));
  const attributesQuery = useQuery(queryOptions('catalog', 'attributes', { query: {} }));
  const blueprintsQuery = useQuery(queryOptions('catalog', 'planBlueprints', undefined));

  const skills = useMemo(() => skillsQuery.data ?? [], [skillsQuery.data]);
  const attributes = useMemo(() => attributesQuery.data ?? [], [attributesQuery.data]);
  const blueprints = blueprintsQuery.data ?? [];

  const [step, setStep] = useState<1 | 2 | 3>(
    initialTier || initialSkillId || initialAttributeId ? 2 : 1,
  );
  const [draft, setDraft] = useState<PlanDraft>(() =>
    initialDraft({
      tier: initialTier ?? (initialAttributeId ? 'strategic' : 'tactical'),
      skillId: initialSkillId,
      attributeId: initialAttributeId,
    }),
  );
  const update: UpdateDraft = (fn) => setDraft(fn);

  const createPlan = useApiMutation('development', 'createPlan', {
    onSuccess: (created) => {
      toast.success(`${PLAN_TIER_META[created.tier].label} plan created.`);
      void navigate({ to: `/plans/${created.id}` as '/' });
    },
  });

  const applyBlueprint = (bp: PlanBlueprint) => {
    setDraft(draftFromBlueprint(bp));
    setStep(2);
    toast.success(`Loaded "${bp.title}" blueprint. Customize anything below.`);
  };

  const compositionError = useMemo(
    () =>
      validatePlanTierComposition({
        tier: draft.tier,
        periodStart: draft.periodStart as IsoDate,
        periodEnd: draft.periodEnd as IsoDate,
        skills: draft.skills.map((s) => ({ skillId: s.skillId, role: s.role })),
        attributeIds: draft.attributeIds,
        kpiCount: namedKpis(draft.kpis).length,
      }),
    [draft],
  );

  const computedTitle = suggestedTitle(draft, attributes, skills, PLAN_TIER_META[draft.tier].label);

  const handleSubmit = () => {
    if (compositionError) {
      toast.error(compositionError.message);
      return;
    }
    createPlan.mutate({ payload: createPlanPayload(draft, computedTitle) });
  };

  return (
    <Page className="max-w-[960px]">
      <div className="grid gap-8">
        <header className="grid gap-4 border-b border-line pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to={'/plans' as '/'}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"
            >
              <ArrowLeftIcon className="size-4" /> Development plans
            </Link>
            <StepHeader step={step} onStep={setStep} />
          </div>
          <div className="grid gap-1">
            <h1 className="font-display text-display font-bold tracking-[-0.03em] text-ink">
              Create a development plan
            </h1>
            <p className="max-w-2xl text-body text-ink-2">
              Pick a horizon that matches your goal. You can run a Point-in-Time sprint alongside a
              Tactical or Strategic plan.
            </p>
          </div>
        </header>

        {step === 1 ? (
          <TierStep
            tier={draft.tier}
            blueprints={blueprints}
            onSelectTier={(next: PlanTier) => setDraft((d) => switchTier(d, next))}
            onApplyBlueprint={applyBlueprint}
            onContinue={() => setStep(2)}
          />
        ) : null}

        {step === 2 ? (
          <ScopeStep
            draft={draft}
            update={update}
            skills={skills}
            attributes={attributes}
            skillsPending={skillsQuery.isPending}
            attributesPending={attributesQuery.isPending}
            titlePlaceholder={computedTitle}
            compositionError={compositionError}
            onBack={() => setStep(1)}
            onContinue={() => setStep(3)}
          />
        ) : null}

        {step === 3 ? (
          <TasksStep
            draft={draft}
            update={update}
            title={computedTitle}
            canSubmit={compositionError === null}
            submitting={createPlan.isPending}
            onBack={() => setStep(2)}
            onSubmit={handleSubmit}
          />
        ) : null}
      </div>
    </Page>
  );
};
