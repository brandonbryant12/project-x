import type { PlanCardSummary } from '@repo/api';
import {
  Button,
  Card,
  Checkbox,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  KpiProgressRow,
  PLAN_TIER_META,
  PlanTierBadge,
  SkillLevelTrack,
  StatusPill,
  toast,
} from '@repo/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, CompassIcon, EllipsisIcon } from 'lucide-react';
import { useApiMutation } from '@/lib/api.ts';
import { formatDate, formatHorizonRemaining } from '@/lib/format.ts';
import { PLAN_EVENT_LABEL, PLAN_STATUS } from '@/lib/lifecycle-presentation.ts';

const scopeLine = (plan: PlanCardSummary): string => {
  if (plan.tier === 'strategic') {
    const parts: Array<string> = [];
    if (plan.attributes.length > 0) {
      parts.push(`Attributes: ${plan.attributes.map((a) => a.name).join(', ')}`);
    }
    if (plan.targetRole) parts.push(`Target role: ${plan.targetRole}`);
    if (parts.length > 0) return parts.join(' · ');
  }
  const parts: Array<string> = [];
  if (plan.primarySkill) {
    parts.push(
      plan.tier === 'point_in_time'
        ? `Target skill: ${plan.primarySkill.name}`
        : `Primary: ${plan.primarySkill.name}`,
    );
  }
  if (plan.secondarySkills.length > 0) {
    parts.push(`Secondary: ${plan.secondarySkills.map((s) => s.name).join(', ')}`);
  }
  return parts.join(' · ');
};

const PlanProgressBand = ({
  plan,
  compact,
}: {
  readonly plan: PlanCardSummary;
  readonly compact: boolean;
}) => {
  const primarySkillEntry = plan.skills.find((s) => s.role === 'primary') ?? plan.skills[0] ?? null;
  const headlineKpi = plan.kpiSummary.headlineKpi ?? plan.kpis[0] ?? null;

  if (plan.tier === 'point_in_time' && primarySkillEntry) {
    return (
      <div className="border-t border-line pt-3.5">
        <SkillLevelTrack
          currentLevel={primarySkillEntry.currentLevel}
          targetLevel={primarySkillEntry.targetLevel}
          currentObservations={primarySkillEntry.nextCriterion?.current ?? 0}
          requiredObservations={primarySkillEntry.nextCriterion?.required ?? 0}
          compact
        />
      </div>
    );
  }
  if (plan.tier !== 'point_in_time' && headlineKpi) {
    return (
      <div className="border-t border-line pt-1">
        <KpiProgressRow
          name={headlineKpi.name}
          unit={headlineKpi.unit}
          baselineValue={headlineKpi.baselineValue}
          currentValue={headlineKpi.currentValue}
          targetValue={headlineKpi.targetValue}
          direction={headlineKpi.direction}
          progressPercent={headlineKpi.progressPercent}
          status={headlineKpi.status}
          checkpoints={headlineKpi.sparklineValues.map((v, i) => ({
            value: v,
            recordedOn: String(i),
          }))}
          compact={compact}
        />
      </div>
    );
  }
  if (plan.tier === 'strategic' && plan.attributes.length > 0) {
    return (
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm text-ink-2">
        <CompassIcon className="size-4 text-tier-strategic" aria-hidden />
        <span>Building {plan.attributes.map((a) => a.name).join(' and ')}</span>
        {plan.targetRole ? <span className="text-ink-3">for {plan.targetRole}</span> : null}
      </div>
    );
  }
  return null;
};

/**
 * Unified 3-tier Development Plan card used across Home Command Center and Plans Hub.
 */
export const PlanCard = ({
  plan,
  compact = false,
  showActionsMenu = false,
}: {
  readonly plan: PlanCardSummary;
  readonly compact?: boolean;
  readonly showActionsMenu?: boolean;
}) => {
  const meta = PLAN_TIER_META[plan.tier];
  const toggleTask = useApiMutation('development', 'activityEvent', {
    onSuccess: (_data, vars) => {
      toast.success(vars.payload.event === 'COMPLETE' ? 'Task marked complete.' : 'Task reopened.');
    },
  });
  const planEvent = useApiMutation('development', 'planEvent', {
    onSuccess: (_d, vars) => {
      toast.success(`${PLAN_EVENT_LABEL[vars.payload.event] ?? 'Plan updated'}.`);
    },
  });

  const scope = scopeLine(plan);
  const horizonText =
    plan.status === 'active'
      ? formatHorizonRemaining(plan.daysRemaining)
      : `${formatDate(plan.periodStart)} to ${formatDate(plan.periodEnd)}`;
  const overflowActions = plan.actions.filter((a) => a !== 'EXPIRE' && a !== 'PROPOSE');
  const visibleTasks = plan.nextTasks.slice(0, compact ? 2 : 3);

  return (
    <Card
      className={cn(
        'grid gap-4 border-l-4 p-5 transition-[border-color,box-shadow] duration-180 ease-standard hover:border-line-strong hover:shadow-card-hover',
        meta.borderLeftClass,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <PlanTierBadge tier={plan.tier} horizon={horizonText} />
            {plan.status !== 'active' ? <StatusPill {...PLAN_STATUS[plan.status]} /> : null}
          </div>
          <Link
            to={`/plans/${plan.id}` as '/'}
            className="font-display text-heading font-semibold text-ink transition-colors duration-160 hover:text-primary-ink hover:underline"
          >
            {plan.title}
          </Link>
          {scope ? <p className="text-sm text-ink-2">{scope}</p> : null}
          {!compact && plan.intent ? (
            <p className="max-w-2xl text-body text-ink-2">{plan.intent}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to={`/plans/${plan.id}` as '/'}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary-ink hover:underline"
          >
            Open plan <ArrowRightIcon className="size-3.5" />
          </Link>
          {showActionsMenu && overflowActions.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${plan.title}`}>
                  <EllipsisIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {overflowActions.map((evt) => (
                  <DropdownMenuItem
                    key={evt}
                    onSelect={() =>
                      planEvent.mutate({ params: { id: plan.id }, payload: { event: evt } })
                    }
                  >
                    {PLAN_EVENT_LABEL[evt] ?? evt}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      <PlanProgressBand plan={plan} compact={compact} />

      {visibleTasks.length > 0 ? (
        <ul className="grid divide-y divide-line border-t border-line pt-1">
          {visibleTasks.map((task) => {
            const done = task.status === 'done';
            return (
              <li key={task.id} className="flex items-center gap-3 py-2.5 first:pt-2 last:pb-0">
                <Checkbox
                  id={`card-task-${task.id}`}
                  checked={done}
                  disabled={toggleTask.isPending}
                  onCheckedChange={(checked) => {
                    toggleTask.mutate({
                      params: { id: task.id },
                      payload: { event: checked === true ? 'COMPLETE' : 'REOPEN' },
                    });
                  }}
                />
                <label
                  htmlFor={`card-task-${task.id}`}
                  className={cn(
                    'flex-1 cursor-pointer truncate text-body',
                    done ? 'text-ink-3 line-through' : 'text-ink',
                  )}
                >
                  {task.title}
                </label>
                {task.dueOn ? (
                  <span className="shrink-0 text-sm text-ink-3 tabular">
                    Due {formatDate(task.dueOn)}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-sm text-ink-3 tabular">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            {plan.taskDone} of {plan.taskTotal} {plan.taskTotal === 1 ? 'task' : 'tasks'} done
          </span>
          {plan.kpiSummary.total > 0 ? (
            <span>
              {plan.kpiSummary.achieved + plan.kpiSummary.onTrack} of {plan.kpiSummary.total}{' '}
              {plan.kpiSummary.total === 1 ? 'KPI' : 'KPIs'} on track
            </span>
          ) : null}
          <span>
            {plan.observationCountInPeriod}{' '}
            {plan.observationCountInPeriod === 1 ? 'observation' : 'observations'}
          </span>
        </div>
        <span>
          {formatDate(plan.periodStart)} to {formatDate(plan.periodEnd)}
        </span>
      </div>
    </Card>
  );
};
