import type { ActivityView, PlanView } from '@repo/api';
import { ACTIVITY_TASK_KINDS, type ActivityTaskKind, type SkillId } from '@repo/domain';
import { Button, Card, Checkbox, cn, Input, NativeSelect, SectionLabel, toast } from '@repo/ui';
import { PlusIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLogDialog } from '@/components/shell/log-dialog-context.tsx';
import { useApiMutation } from '@/lib/api.ts';
import { formatDate } from '@/lib/format.ts';

const TASK_KIND_LABEL: Record<ActivityTaskKind, string> = {
  practice: 'Practice',
  observable_work: 'Observable work',
  milestone: 'Milestone',
};

const TaskRow = ({
  task,
  planId,
  isOwner,
  togglePending,
  onToggle,
}: {
  readonly task: ActivityView;
  readonly planId: PlanView['id'];
  readonly isOwner: boolean;
  readonly togglePending: boolean;
  readonly onToggle: (event: 'COMPLETE' | 'REOPEN') => void;
}) => {
  const log = useLogDialog();
  const done = task.status === 'done';
  const canToggle = task.actions.includes('COMPLETE') || task.actions.includes('REOPEN');

  return (
    <div className="flex items-start gap-3.5 px-5 py-4 transition-colors duration-160 hover:bg-sunken/40">
      <Checkbox
        id={`plan-task-${task.id}`}
        checked={done}
        disabled={!canToggle || togglePending}
        onCheckedChange={(checked) => onToggle(checked === true ? 'COMPLETE' : 'REOPEN')}
        className="mt-1"
      />
      {/* On phones the action drops under the text instead of squeezing it into a column. */}
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid min-w-0 flex-1 gap-1">
          <label
            htmlFor={`plan-task-${task.id}`}
            className={cn(
              'cursor-pointer text-body font-medium',
              done ? 'text-ink-3 line-through' : 'text-ink',
            )}
          >
            {task.title}
          </label>
          {task.description ? <p className="text-sm text-ink-2">{task.description}</p> : null}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink-3 tabular">
            <span>{TASK_KIND_LABEL[task.taskKind]}</span>
            {task.targetSkills.length > 0 ? (
              <span>· {task.targetSkills.map((s) => s.name).join(', ')}</span>
            ) : null}
            {task.dueOn ? <span>· Due {formatDate(task.dueOn)}</span> : null}
            {task.interactions.length > 0 ? <span>· {task.interactions.length} logged</span> : null}
          </p>
        </div>
        {isOwner ? (
          <Button
            size="sm"
            variant="ghost"
            className="-ml-2.5 self-start sm:ml-0"
            onClick={() =>
              log.show({
                planId,
                activityId: task.id,
                skillId: task.targetSkills[0]?.id ?? null,
              })
            }
          >
            Ask for feedback
          </Button>
        ) : null}
      </div>
    </div>
  );
};

const AddTaskForm = ({ plan }: { readonly plan: PlanView }) => {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskKind, setNewTaskKind] = useState<ActivityTaskKind>('observable_work');
  const [newTaskSkillId, setNewTaskSkillId] = useState<string>(plan.skills[0]?.skill.id ?? '');
  const addActivity = useApiMutation('development', 'addActivity', {
    onSuccess: () => {
      setNewTaskTitle('');
      toast.success('Task added to plan.');
    },
  });

  const handleAddTask = (e: FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    const skillId = (newTaskSkillId || plan.skills[0]?.skill.id) as SkillId | undefined;
    if (!title || !skillId) return;
    addActivity.mutate({
      params: { id: plan.id },
      payload: {
        templateId: null,
        title,
        description: '',
        taskKind: newTaskKind,
        targetSkillIds: [skillId],
        dueOn: plan.periodEnd,
        intendedObserverId: plan.coach?.id ?? plan.leader?.id ?? null,
        intendedMode: plan.coach || plan.leader ? 'saw_it' : null,
      },
    });
  };

  return (
    <form
      onSubmit={handleAddTask}
      className="grid gap-2.5 bg-sunken/40 p-4 sm:grid-cols-[11rem_minmax(0,1fr)_auto]"
    >
      <Input
        aria-label="Add a task to this plan"
        placeholder="Add a task or upcoming client meeting"
        value={newTaskTitle}
        onChange={(e) => setNewTaskTitle(e.target.value)}
        className="sm:col-span-3"
      />
      <NativeSelect
        aria-label="Task kind"
        value={newTaskKind}
        onChange={(e) => setNewTaskKind(e.target.value as ActivityTaskKind)}
      >
        {ACTIVITY_TASK_KINDS.map((k) => (
          <option key={k} value={k}>
            {TASK_KIND_LABEL[k]}
          </option>
        ))}
      </NativeSelect>
      {plan.skills.length > 1 ? (
        <NativeSelect
          aria-label="Linked skill for new task"
          value={newTaskSkillId}
          onChange={(e) => setNewTaskSkillId(e.target.value)}
        >
          {plan.skills.map((s) => (
            <option key={s.skill.id} value={s.skill.id}>
              Skill: {s.skill.name}
            </option>
          ))}
        </NativeSelect>
      ) : (
        <span aria-hidden="true" className="hidden sm:block" />
      )}
      <Button
        type="submit"
        variant="secondary"
        disabled={newTaskTitle.trim().length < 2 || addActivity.isPending}
      >
        <PlusIcon /> Add
      </Button>
    </form>
  );
};

/** The plan's task checklist: toggle tasks done, ask for feedback on one, add new ones. */
export const PlanTasksSection = ({
  plan,
  isOwner,
}: {
  readonly plan: PlanView;
  readonly isOwner: boolean;
}) => {
  const toggleTask = useApiMutation('development', 'activityEvent', {
    onSuccess: (_d, vars) => {
      toast.success(vars.payload.event === 'COMPLETE' ? 'Task completed.' : 'Task reopened.');
    },
  });
  return (
    <section className="grid gap-3" aria-labelledby="tasks-heading">
      <div className="flex items-baseline justify-between gap-2">
        <SectionLabel id="tasks-heading">Tasks and practice checklist</SectionLabel>
        <span className="text-sm text-ink-3 tabular">
          {plan.taskSummary.done} of {plan.taskSummary.total} completed
        </span>
      </div>

      <Card className="divide-y divide-line overflow-hidden">
        {plan.activities.length > 0 ? (
          plan.activities.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              planId={plan.id}
              isOwner={isOwner}
              togglePending={toggleTask.isPending}
              onToggle={(event) =>
                toggleTask.mutate({ params: { id: task.id }, payload: { event } })
              }
            />
          ))
        ) : (
          <p className="px-5 py-4 text-body text-ink-3">
            No tasks added yet. Add concrete client meetings or practice items below.
          </p>
        )}

        {isOwner ? <AddTaskForm plan={plan} /> : null}
      </Card>
    </section>
  );
};
