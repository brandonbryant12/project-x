import { ACTIVITY_TASK_KINDS, PLAN_TIER_CONFIG, type ActivityTaskKind } from '@repo/domain';
import {
  Button,
  Card,
  cn,
  FieldHint,
  Input,
  NativeSelect,
  PLAN_TIER_META,
  PlanTierBadge,
} from '@repo/ui';
import { ArrowLeftIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { addDaysIso } from '@/lib/format.ts';
import { namedKpis, TASK_KIND_LABEL, type PlanDraft, type UpdateDraft } from './plan-draft.ts';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const NewTaskForm = ({
  draft,
  update,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
}) => {
  const [title, setTitle] = useState('');
  const [taskKind, setTaskKind] = useState<ActivityTaskKind>('observable_work');

  const addTask = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const defaultDays = PLAN_TIER_CONFIG[draft.tier].defaultDays;
    const task = {
      key: `task-${Date.now()}`,
      title: trimmed,
      description: '',
      taskKind,
      dueOn: addDaysIso(Math.min(10, Math.max(3, Math.floor(defaultDays / 2)))),
      targetSkillIds: draft.skills.slice(0, 2).map((s) => s.skillId),
    };
    update((d) => ({ ...d, tasks: [...d.tasks, task] }));
    setTitle('');
  };

  return (
    <div className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto]">
      <Input
        aria-label="New task title"
        placeholder="e.g. Run 2 structured discovery meetings using goal-mapping sheet"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addTask();
          }
        }}
      />
      <NativeSelect
        aria-label="Task kind"
        value={taskKind}
        onChange={(e) => setTaskKind(e.target.value as ActivityTaskKind)}
      >
        {ACTIVITY_TASK_KINDS.map((k) => (
          <option key={k} value={k}>
            {TASK_KIND_LABEL[k]}
          </option>
        ))}
      </NativeSelect>
      <Button
        type="button"
        variant="secondary"
        disabled={title.trim().length < 2}
        onClick={addTask}
      >
        <PlusIcon /> Add task
      </Button>
    </div>
  );
};

const LaunchSummary = ({ draft, title }: { readonly draft: PlanDraft; readonly title: string }) => {
  const kpiCount = namedKpis(draft.kpis).length;
  const attributeCount = draft.attributeIds.length;
  return (
    <Card className={cn('grid gap-3 border-l-4 p-5', PLAN_TIER_META[draft.tier].borderLeftClass)}>
      <PlanTierBadge tier={draft.tier} horizon={`${draft.periodStart} to ${draft.periodEnd}`} />
      <p className="font-display text-heading font-semibold text-ink">{title}</p>
      {draft.intent.trim() ? <p className="text-body text-ink-2">{draft.intent.trim()}</p> : null}
      <p className="text-sm text-ink-2 tabular">
        {plural(draft.skills.length, 'skill', 'skills')}
        {attributeCount > 0 ? ` · ${plural(attributeCount, 'attribute', 'attributes')}` : ''}
        {kpiCount > 0 ? ` · ${kpiCount} KPIs` : ''}
        {` · ${plural(draft.tasks.length, 'starter task', 'starter tasks')}`}
      </p>
      <FieldHint>
        Your plan starts active right away and is shared with your leader and coaches.
      </FieldHint>
    </Card>
  );
};

/** Step 3: starter tasks, a review of the plan, and launch. */
export const TasksStep = ({
  draft,
  update,
  title,
  canSubmit,
  submitting,
  onBack,
  onSubmit,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
  readonly title: string;
  readonly canSubmit: boolean;
  readonly submitting: boolean;
  readonly onBack: () => void;
  readonly onSubmit: () => void;
}) => (
  <div className="grid gap-7">
    <section className="grid gap-3" aria-labelledby="tasks-step-heading">
      <div>
        <h2 id="tasks-step-heading" className="font-display text-heading font-semibold text-ink">
          Starter tasks and practice activities
        </h2>
        <p className="text-body text-ink-2">
          Add concrete meetings, reviews, or practice items you will check off as you go.
        </p>
      </div>

      <Card className="divide-y divide-line">
        {draft.tasks.map((t) => (
          <div
            key={t.key}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
          >
            <div className="grid min-w-0 flex-1 gap-0.5">
              <span className="text-body font-medium text-ink">{t.title}</span>
              <span className="text-sm text-ink-3 tabular">
                {TASK_KIND_LABEL[t.taskKind]}
                {t.dueOn ? ` · Target ${t.dueOn}` : ''}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${t.title}`}
              onClick={() =>
                update((d) => ({ ...d, tasks: d.tasks.filter((x) => x.key !== t.key) }))
              }
            >
              <Trash2Icon />
            </Button>
          </div>
        ))}
        <NewTaskForm draft={draft} update={update} />
      </Card>
    </section>

    <LaunchSummary draft={draft} title={title} />

    <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeftIcon /> Back
      </Button>
      <Button variant="primary" disabled={!canSubmit || submitting} onClick={onSubmit}>
        {submitting ? 'Creating plan...' : `Create ${PLAN_TIER_META[draft.tier].label} plan`}
      </Button>
    </div>
  </div>
);
