import type { PlanKpiView, PlanView, RecentObservationItem } from '@repo/api';
import {
  KPI_DIRECTIONS,
  KPI_METRIC_KINDS,
  OBSERVATION_MODE_LABELS,
  type IsoDate,
  type KpiDirection,
  type KpiMetricKind,
  type SkillId,
} from '@repo/domain';
import {
  AttributeRollupBar,
  Button,
  Card,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  Input,
  KpiProgressRow,
  Label,
  NativeSelect,
  PersonAvatar,
  PersonChip,
  PLAN_TIER_META,
  PlanTierBadge,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SectionLabel,
  SkillLevelTrack,
  StatusPill,
  toast,
} from '@repo/ui';
import { Link } from '@tanstack/react-router';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  EllipsisIcon,
  MessageSquarePlusIcon,
  PlusIcon,
  SendIcon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Page } from '@/components/page.tsx';
import { useLogDialog } from '@/components/shell/log-dialog-context.tsx';
import { ReviseEvidenceDialog } from '@/features/feedback-requests/revise-evidence-dialog.tsx';
import { PlanTasksSection } from './plan-tasks.tsx';
import { useApiMutation } from '@/lib/api.ts';
import { formatDate, formatHorizonRemaining, kindLabel, todayIso } from '@/lib/format.ts';
import { OBSERVATION_STATUS, PLAN_EVENT_LABEL, PLAN_STATUS } from '@/lib/lifecycle-presentation.ts';
import { useSession } from '@/lib/session.ts';

const KpiCheckpointPopover = ({
  planId,
  kpi,
}: {
  readonly planId: PlanView['id'];
  readonly kpi: PlanKpiView;
}) => {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(kpi.currentValue));
  const [recordedOn, setRecordedOn] = useState(todayIso());
  const [note, setNote] = useState('');

  const record = useApiMutation('development', 'recordKpiCheckpoint', {
    onSuccess: () => {
      toast.success(`Updated ${kpi.name}.`);
      setNote('');
      setOpen(false);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(value);
    if (Number.isNaN(numeric)) return;
    record.mutate({
      params: { id: planId, kpiId: kpi.id },
      payload: {
        recordedOn: recordedOn as IsoDate,
        value: numeric,
        note: note.trim() || null,
      },
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="secondary">
          Update
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-4">
        <form className="grid gap-3" onSubmit={submit}>
          <p className="font-display text-body font-semibold text-ink">Log KPI checkpoint</p>
          <div className="grid grid-cols-2 gap-2.5">
            <Field>
              <Label htmlFor={`kpi-val-${kpi.id}`}>New value ({kpi.unit})</Label>
              <Input
                id={`kpi-val-${kpi.id}`}
                type="number"
                step="any"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            </Field>
            <Field>
              <Label htmlFor={`kpi-date-${kpi.id}`}>Date</Label>
              <Input
                id={`kpi-date-${kpi.id}`}
                type="date"
                value={recordedOn}
                onChange={(e) => setRecordedOn(e.target.value)}
                required
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor={`kpi-note-${kpi.id}`}>Context note (optional)</Label>
            <Input
              id={`kpi-note-${kpi.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Updated after Q4 review cycle"
              maxLength={400}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="primary" disabled={record.isPending}>
              {record.isPending ? 'Saving...' : 'Save update'}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
};

const defaultUnitForKind = (mk: KpiMetricKind) => {
  if (mk === 'percentage') return '%';
  if (mk === 'currency') return '$';
  if (mk === 'duration_days') return 'days';
  if (mk === 'rating') return 'score';
  return 'count';
};

const HeaderPrimaryAction = ({
  plan,
  isOwner,
  primaryLifecycle,
  pending,
  onEvent,
  onAskFeedback,
}: {
  readonly plan: PlanView;
  readonly isOwner: boolean;
  readonly primaryLifecycle: ReadonlyArray<PlanView['actions'][number]>;
  readonly pending: boolean;
  readonly onEvent: (evt: PlanView['actions'][number]) => void;
  readonly onAskFeedback: () => void;
}) => {
  if (primaryLifecycle.length > 0) {
    return (
      <>
        {primaryLifecycle.map((evt) => (
          <Button key={evt} variant="primary" disabled={pending} onClick={() => onEvent(evt)}>
            {PLAN_EVENT_LABEL[evt] ?? evt}
          </Button>
        ))}
      </>
    );
  }
  if (isOwner) {
    return (
      <Button variant="primary" onClick={onAskFeedback}>
        <SendIcon /> Ask for feedback
      </Button>
    );
  }
  return (
    <Button variant="primary" asChild>
      <Link to="/observations/new" search={{ for: plan.owner.id }}>
        <MessageSquarePlusIcon /> Give feedback
      </Link>
    </Button>
  );
};

const AddKpiInline = ({ planId }: { readonly planId: PlanView['id'] }) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [metricKind, setMetricKind] = useState<KpiMetricKind>('percentage');
  const [unit, setUnit] = useState('%');
  const [direction, setDirection] = useState<KpiDirection>('higher_is_better');
  const [baseline, setBaseline] = useState('0');
  const [target, setTarget] = useState('100');

  const addKpi = useApiMutation('development', 'addKpi', {
    onSuccess: () => {
      toast.success('KPI added to plan.');
      setName('');
      setOpen(false);
    },
  });

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <PlusIcon /> Add KPI
      </Button>
    );
  }

  return (
    <Card className="grid gap-3 p-4">
      <p className="text-body font-semibold text-ink">Add a KPI</p>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length < 2) return;
          addKpi.mutate({
            params: { id: planId },
            payload: {
              name: name.trim(),
              metricKind,
              unit: unit.trim() || '%',
              direction,
              baselineValue: Number(baseline) || 0,
              targetValue: Number(target) || 0,
            },
          });
        }}
      >
        <Input
          placeholder="KPI name, e.g. Discovery-to-plan conversion"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <div className="grid grid-cols-2 gap-2.5">
          <NativeSelect
            aria-label="Metric type"
            value={metricKind}
            onChange={(e) => {
              const mk = e.target.value as KpiMetricKind;
              setMetricKind(mk);
              setUnit(defaultUnitForKind(mk));
            }}
          >
            {KPI_METRIC_KINDS.map((mk) => (
              <option key={mk} value={mk}>
                {mk.replace('_', ' ')}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Direction"
            value={direction}
            onChange={(e) => setDirection(e.target.value as KpiDirection)}
          >
            {KPI_DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {d === 'higher_is_better' ? 'Higher is better' : 'Lower is better'}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <Input
            aria-label="Unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="Unit"
          />
          <Input
            aria-label="Baseline"
            type="number"
            step="any"
            value={baseline}
            onChange={(e) => setBaseline(e.target.value)}
            placeholder="Baseline"
          />
          <Input
            aria-label="Target"
            type="number"
            step="any"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Target"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" size="sm" variant="primary" disabled={addKpi.isPending}>
            {addKpi.isPending ? 'Adding...' : 'Add KPI'}
          </Button>
        </div>
      </form>
    </Card>
  );
};

const ObservationRow = ({ item }: { readonly item: RecentObservationItem }) => (
  <li className="grid gap-3 px-5 py-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
        <span className="font-medium text-ink tabular">{formatDate(item.occurredOn)}</span>
        <span>·</span>
        <span>{item.activityTitle}</span>
        <span>·</span>
        <span>{OBSERVATION_MODE_LABELS[item.mode]}</span>
      </div>
      <StatusPill {...OBSERVATION_STATUS[item.status]} />
    </div>

    <div className="flex flex-wrap items-center gap-2.5">
      <PersonAvatar person={item.observer} size="xs" />
      <span className="text-body font-medium text-ink">{item.observer.displayName}</span>
      <span className="text-sm text-primary-ink">
        {item.ratings
          .map((r) => `${r.skill.name}${r.levelName ? ` (${r.levelName})` : ''}`)
          .join(' · ')}
      </span>
    </div>

    {item.narrativeVisible && item.narrativeSaw ? (
      <blockquote className="narrative border-l-2 border-primary pl-3.5 text-ink">
        “{item.narrativeSaw}”
      </blockquote>
    ) : null}

    {item.narrativeVisible && item.narrativeNext ? (
      <p className="text-body text-ink-2">
        <span className="font-medium text-ink">Try next time: </span>
        {item.narrativeNext}
      </p>
    ) : null}

    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-ink-3">{kindLabel(item.kind)}</span>
      <Link
        to="/observations/$id"
        params={{ id: item.id }}
        className="inline-flex items-center gap-1 font-medium text-primary-ink hover:underline"
      >
        Open details <ArrowRightIcon className="size-3.5" />
      </Link>
    </div>
  </li>
);

const PlanHeader = ({
  plan,
  isOwner,
  onAskFeedback,
}: {
  readonly plan: PlanView;
  readonly isOwner: boolean;
  readonly onAskFeedback: () => void;
}) => {
  const meta = PLAN_TIER_META[plan.tier];
  const planEvent = useApiMutation('development', 'planEvent', {
    onSuccess: (_d, vars) => {
      toast.success(`${PLAN_EVENT_LABEL[vars.payload.event] ?? 'Plan updated'}.`);
    },
  });
  const overflowActions = plan.actions.filter(
    (a) => a !== 'EXPIRE' && a !== 'PROPOSE' && a !== 'AGREE' && a !== 'RESUME',
  );
  const primaryLifecycle = plan.actions.filter((a) => a === 'AGREE' || a === 'RESUME');
  const period = `${formatDate(plan.periodStart)} to ${formatDate(plan.periodEnd)}`;
  const horizonText =
    plan.status === 'active' ? `${period} · ${formatHorizonRemaining(plan.daysRemaining)}` : period;

  return (
    <header className="grid gap-4 border-b border-line pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={'/plans' as '/'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"
        >
          <ArrowLeftIcon className="size-4" /> Development plans
        </Link>
        {plan.parentPlan ? (
          <Link
            to={`/plans/${plan.parentPlan.id}` as '/'}
            className="text-sm text-primary-ink hover:underline"
          >
            Part of Strategic plan: {plan.parentPlan.title}
          </Link>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <PlanTierBadge tier={plan.tier} horizon={horizonText} />
            {plan.status !== 'active' ? <StatusPill {...PLAN_STATUS[plan.status]} /> : null}
          </div>
          <h1 className="font-display text-display font-bold tracking-[-0.03em] text-ink">
            {plan.title}
          </h1>
          {plan.intent ? <p className="max-w-2xl text-body text-ink-2">{plan.intent}</p> : null}
          {plan.targetRole ? (
            <p className="text-sm font-medium text-tier-strategic-ink">
              Target role: {plan.targetRole}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HeaderPrimaryAction
            plan={plan}
            isOwner={isOwner}
            primaryLifecycle={primaryLifecycle}
            pending={planEvent.isPending}
            onEvent={(evt) =>
              planEvent.mutate({ params: { id: plan.id }, payload: { event: evt } })
            }
            onAskFeedback={onAskFeedback}
          />

          {overflowActions.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label="Plan actions">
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

      {/* Subtle horizon elapsed track + coaching team */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-6">
          {!isOwner ? <PersonChip person={plan.owner} subtitle="Plan owner" size="xs" /> : null}
          {plan.coach ? <PersonChip person={plan.coach} subtitle="Coach" size="xs" /> : null}
          {plan.leader ? <PersonChip person={plan.leader} subtitle="Leader" size="xs" /> : null}
        </div>
        <div className="flex items-center gap-2.5 text-sm text-ink-3 tabular">
          <span>Timeline</span>
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-sunken">
            <div
              className={cn('h-full rounded-full', meta.railClass)}
              style={{ width: `${Math.max(4, Math.min(100, plan.timeElapsedPercent))}%` }}
            />
          </div>
          <span>{Math.round(plan.timeElapsedPercent)}%</span>
        </div>
      </div>
    </header>
  );
};

const HeldNoteBanner = ({
  plan,
  onRevise,
}: {
  readonly plan: PlanView;
  readonly onRevise: (interactionId: string | null) => void;
}) => {
  if (plan.heldInteractions.length === 0) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 border-warning/40 bg-warning-soft/55 px-5 py-3.5">
      <div className="flex items-start gap-2.5 text-body text-warning-ink">
        <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          A reflection note is held for privacy (it appears to include client details). Revise it
          before sharing with your observer.
        </span>
      </div>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => onRevise(plan.heldInteractions[0]?.interactionId ?? null)}
      >
        Revise note
      </Button>
    </Card>
  );
};

const PlanObservationsSection = ({
  plan,
  isOwner,
  onAskFeedback,
}: {
  readonly plan: PlanView;
  readonly isOwner: boolean;
  readonly onAskFeedback: () => void;
}) => {
  const [obsSkillFilter, setObsSkillFilter] = useState<string>('all');
  const filteredObservations =
    obsSkillFilter === 'all'
      ? plan.linkedObservations
      : plan.linkedObservations.filter((o) => o.ratings.some((r) => r.skill.id === obsSkillFilter));

  return (
    <section className="grid gap-3" aria-labelledby="observations-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel id="observations-heading">
          Linked observations ({filteredObservations.length})
        </SectionLabel>
        {plan.skills.length > 1 ? (
          <NativeSelect
            aria-label="Filter observations by skill"
            value={obsSkillFilter}
            onChange={(e) => setObsSkillFilter(e.target.value)}
            className="h-8.5 w-48 text-sm"
          >
            <option value="all">All plan skills</option>
            {plan.skills.map((s) => (
              <option key={s.skill.id} value={s.skill.id}>
                {s.skill.name}
              </option>
            ))}
          </NativeSelect>
        ) : null}
      </div>

      {filteredObservations.length > 0 ? (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {filteredObservations.map((obs) => (
              <ObservationRow key={obs.id} item={obs} />
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState
          action={
            isOwner ? (
              <Button size="sm" variant="secondary" onClick={onAskFeedback}>
                <SendIcon /> Ask for feedback
              </Button>
            ) : undefined
          }
        >
          No observations recorded for this plan yet. Request feedback after completing a task
          above.
        </EmptyState>
      )}
    </section>
  );
};

const PlanAttributesSection = ({ plan }: { readonly plan: PlanView }) => {
  if (plan.attributes.length === 0) return null;
  return (
    <section className="grid gap-3" aria-labelledby="plan-attributes-heading">
      <SectionLabel id="plan-attributes-heading">Attribute readiness</SectionLabel>
      <div className="grid gap-4">
        {plan.attributes.map((a) => (
          <Card key={a.attribute.id} className="p-5">
            <AttributeRollupBar
              name={a.attribute.name}
              summary={a.progress.summary}
              readinessScore={a.progress.readinessScore}
              skillsMastered={a.progress.skillsMastered}
              totalSkills={a.progress.totalSkills}
              averageLevel={a.progress.averageLevel}
              recentDeltaPoints={a.progress.recentDeltaPoints}
              targetRoles={a.progress.targetRoles}
              action={
                <Link
                  to={`/attributes/${a.attribute.slug}` as '/'}
                  className="text-sm font-medium text-primary-ink hover:underline"
                >
                  View map
                </Link>
              }
            />
          </Card>
        ))}
      </div>
    </section>
  );
};

const kpiCheckpointPoints = (kpi: PlanKpiView) =>
  kpi.checkpoints.length > 0
    ? kpi.checkpoints.map((c) => ({
        id: c.id,
        value: c.value,
        recordedOn: c.recordedOn,
        note: c.note,
      }))
    : kpi.sparklineValues.map((v, i) => ({ value: v, recordedOn: String(i) }));

const PlanKpisSection = ({
  plan,
  isOwner,
}: {
  readonly plan: PlanView;
  readonly isOwner: boolean;
}) => {
  if (plan.tier === 'point_in_time' && plan.kpis.length === 0) return null;
  return (
    <section className="grid gap-3" aria-labelledby="plan-kpis-heading">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel id="plan-kpis-heading">KPI progress</SectionLabel>
        {isOwner ? <AddKpiInline planId={plan.id} /> : null}
      </div>
      {plan.kpis.length > 0 ? (
        <Card className="divide-y divide-line px-5 py-1">
          {plan.kpis.map((kpi) => (
            <KpiProgressRow
              key={kpi.id}
              name={kpi.name}
              subtitle={kpi.linkedSkill?.name ?? kpi.linkedAttribute?.name ?? undefined}
              unit={kpi.unit}
              baselineValue={kpi.baselineValue}
              currentValue={kpi.currentValue}
              targetValue={kpi.targetValue}
              direction={kpi.direction}
              progressPercent={kpi.progressPercent}
              status={kpi.status}
              checkpoints={kpiCheckpointPoints(kpi)}
              action={
                kpi.canRecordCheckpoint ? (
                  <KpiCheckpointPopover planId={plan.id} kpi={kpi} />
                ) : undefined
              }
            />
          ))}
        </Card>
      ) : (
        <Card className="p-5 text-body text-ink-2">
          No KPIs attached yet. Add a metric to track measurable business outcomes.
        </Card>
      )}
    </section>
  );
};

const PlanSkillsSection = ({
  plan,
  isOwner,
  onAskFeedback,
}: {
  readonly plan: PlanView;
  readonly isOwner: boolean;
  readonly onAskFeedback: (skillId: SkillId) => void;
}) => (
  <section className="grid gap-3" aria-labelledby="plan-skills-heading">
    <SectionLabel id="plan-skills-heading">Skills in this plan</SectionLabel>
    <Card className="divide-y divide-line">
      {plan.skills.map((entry) => {
        const primaryCrit = entry.progress.criteria[0];
        return (
          <div key={entry.skill.id} className="grid gap-3 p-5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="grid gap-0.5">
                <Link
                  to={`/skills/${entry.skill.slug}` as '/'}
                  className="text-body font-semibold text-ink hover:text-primary-ink hover:underline"
                >
                  {entry.skill.name}
                </Link>
                <span className="text-sm text-ink-3">
                  {entry.role === 'primary' ? 'Primary skill' : 'Secondary skill'} · Goal:{' '}
                  {entry.targetLevelName}
                </span>
              </div>
              {isOwner ? (
                <button
                  type="button"
                  onClick={() => onAskFeedback(entry.skill.id)}
                  className="cursor-pointer text-sm font-medium text-primary-ink hover:underline"
                >
                  Ask feedback
                </button>
              ) : null}
            </div>
            <SkillLevelTrack
              heldLevels={entry.progress.heldLevels}
              targetLevel={entry.targetLevel}
              currentObservations={primaryCrit?.current ?? 0}
              requiredObservations={primaryCrit?.required ?? 0}
            />
          </div>
        );
      })}
    </Card>
  </section>
);

const ChildPlansSection = ({ plan }: { readonly plan: PlanView }) => {
  if (plan.childPlans.length === 0) return null;
  return (
    <section className="grid gap-3" aria-labelledby="child-plans-heading">
      <SectionLabel id="child-plans-heading">Linked short-term plans</SectionLabel>
      <Card className="divide-y divide-line">
        {plan.childPlans.map((child) => (
          <Link
            key={child.id}
            to={`/plans/${child.id}` as '/'}
            className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-160 hover:bg-sunken/70"
          >
            <div className="grid gap-0.5">
              <PlanTierBadge tier={child.tier} horizon={false} variant="compact" />
              <span className="text-body font-medium text-ink">{child.title}</span>
            </div>
            <ArrowRightIcon className="size-4 text-ink-3" />
          </Link>
        ))}
      </Card>
    </section>
  );
};

const PlanTryNextTime = ({ tip }: { readonly tip: PlanView['tryNextTime'] }) => {
  if (!tip) return null;
  return (
    <section className="grid gap-3" aria-labelledby="plan-try-next">
      <SectionLabel id="plan-try-next">Try next time</SectionLabel>
      <Card className="grid gap-2 border-l-4 border-l-primary bg-primary-soft/35 p-4">
        <p className="text-body text-ink">“{tip.sentence}”</p>
        <Link
          to="/observations/$id"
          params={{ id: tip.observationId }}
          className="text-sm text-ink-3 hover:text-ink hover:underline"
        >
          From {tip.observer.displayName} · {formatDate(tip.signedAt)}
        </Link>
      </Card>
    </section>
  );
};

/**
 * Plan Detail Workspace (`/plans/$planId`):
 * 2-column execution hub unifying interactive Tasks, KPI progress & live checkpoint
 * updates, Attribute rollups, Skill level tracks, and Linked Observations.
 */
export const PlanDetailScreen = ({ plan }: { readonly plan: PlanView }) => {
  const session = useSession();
  const log = useLogDialog();
  const isOwner = session.person.id === plan.owner.id;
  const [revising, setRevising] = useState<string | null>(null);
  const askFeedback = (skillId: SkillId | null = plan.skills[0]?.skill.id ?? null) =>
    log.show({ planId: plan.id, skillId });

  return (
    <Page>
      <div className="grid gap-8">
        <PlanHeader plan={plan} isOwner={isOwner} onAskFeedback={() => askFeedback()} />

        {isOwner ? <HeldNoteBanner plan={plan} onRevise={setRevising} /> : null}

        {/* 2-Column Main Workspace */}
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)]">
          {/* LEFT COLUMN: Interactive Tasks + Linked Observations */}
          <div className="grid content-start gap-8">
            <PlanTasksSection plan={plan} isOwner={isOwner} />
            <PlanObservationsSection
              plan={plan}
              isOwner={isOwner}
              onAskFeedback={() => askFeedback()}
            />
          </div>

          {/* RIGHT COLUMN: Attributes, KPIs, Skills, Try Next Time */}
          <aside className="grid content-start gap-8">
            <PlanAttributesSection plan={plan} />
            <PlanKpisSection plan={plan} isOwner={isOwner} />
            <PlanSkillsSection plan={plan} isOwner={isOwner} onAskFeedback={askFeedback} />
            <ChildPlansSection plan={plan} />
            <PlanTryNextTime tip={plan.tryNextTime} />
          </aside>
        </div>
      </div>

      {isOwner ? (
        <ReviseEvidenceDialog interactionId={revising} onClose={() => setRevising(null)} />
      ) : null}
    </Page>
  );
};
