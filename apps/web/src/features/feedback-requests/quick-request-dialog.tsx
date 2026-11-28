import type { EligibleObserverSummary, SkillRef } from '@repo/api';
import {
  INTERACTION_KINDS,
  LOG_WINDOW_DAYS,
  OBSERVATION_MODES,
  type ActivityId,
  type InteractionKind,
  type ObservationMode,
  type PersonId,
  type PlanId,
  type SkillId,
} from '@repo/domain';
import {
  AssistantNote,
  Button,
  cn,
  Field,
  FieldHint,
  Input,
  Label,
  PersonAvatar,
  SegmentedControl,
  SegmentedItem,
  Skeleton,
  Textarea,
  toast,
} from '@repo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Effect } from 'effect';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { useState } from 'react';
import { ResponsiveDialog } from '@/components/responsive-dialog.tsx';
import { useLogDialog } from '@/components/shell/log-dialog-context.tsx';
import { callEffect, describeError, queryOptions } from '@/lib/api.ts';
import { pure, useFoldkit } from '@/lib/foldkit.ts';
import { daysAgoIso, kindLabel, todayIso } from '@/lib/format.ts';
import { BASIS_LABEL } from '@/lib/lifecycle-presentation.ts';
import {
  initialQuickRequestModel,
  quickRequestOccurredOn,
  quickRequestPrivacy,
  submitCommand,
  updateQuickRequest,
  type RequestWhen,
} from './quick-request-tea.ts';

type When = RequestWhen;

const MODE_LABELS: Record<ObservationMode, string> = {
  saw_it: 'They were there',
  reviewed_work: 'Reviewing recording / work',
  discussed: 'We will debrief it',
};

const QUICK_KINDS: ReadonlyArray<InteractionKind> = [
  'client_meeting',
  'prospect_meeting',
  'book_review',
  'presentation',
  'team_conversation',
];

const pickDefaultSkills = (
  preselected: string | null,
  focusSkills: ReadonlyArray<SkillRef>,
  allSkills: ReadonlyArray<{ id: SkillId }>,
): ReadonlyArray<SkillId> => {
  if (preselected) return [preselected as SkillId];
  if (focusSkills[0]) return [focusSkills[0].id];
  if (allSkills[0]) return [allSkills[0].id];
  return [];
};

const ObserverCards = ({
  observers,
  activeId,
  onSelect,
}: {
  readonly observers: ReadonlyArray<EligibleObserverSummary>;
  readonly activeId: PersonId | null;
  readonly onSelect: (id: PersonId) => void;
}) => (
  <fieldset className="grid gap-2">
    <legend className="text-sm font-medium text-ink">Who can give feedback?</legend>
    <div className="grid gap-2 sm:grid-cols-2">
      {observers.map((o) => {
        const selected = activeId === o.person.id;
        return (
          <button
            key={o.person.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(o.person.id)}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-[border-color,background-color] duration-160 ease-standard',
              selected
                ? 'border-primary bg-primary-soft/55 ring-1 ring-primary/30'
                : 'border-line bg-surface hover:bg-sunken',
            )}
          >
            <PersonAvatar person={o.person} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body font-medium text-ink">
                {o.person.displayName}
              </span>
              <span className="block text-sm text-ink-3">{BASIS_LABEL[o.basis]}</span>
            </span>
            {selected ? <CheckIcon className="size-4 shrink-0 text-primary" /> : null}
          </button>
        );
      })}
    </div>
  </fieldset>
);

const SkillToggle = ({
  name,
  on,
  onClick,
}: {
  readonly name: string;
  readonly on: boolean;
  readonly onClick: () => void;
}) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={cn(
      'inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-sm transition-[border-color,background-color,color] duration-160 ease-standard',
      on
        ? 'border-primary bg-primary-soft font-medium text-primary-ink'
        : 'border-line bg-surface text-ink-2 hover:bg-sunken',
    )}
  >
    {on ? <CheckIcon className="size-3.5" aria-hidden /> : null}
    {name}
  </button>
);

const SkillSelector = ({
  focusSkills,
  allSkills,
  selected,
  onToggle,
}: {
  readonly focusSkills: ReadonlyArray<SkillRef>;
  readonly allSkills: ReadonlyArray<SkillRef>;
  readonly selected: ReadonlyArray<SkillId>;
  readonly onToggle: (id: SkillId) => void;
}) => {
  const [showAll, setShowAll] = useState(false);
  const focusIds = new Set(focusSkills.map((s) => s.id));
  const primary = focusSkills.length > 0 ? focusSkills : allSkills;
  const extras = focusSkills.length > 0 ? allSkills.filter((s) => !focusIds.has(s.id)) : [];
  return (
    <Field>
      <Label>Which skills? (up to 3)</Label>
      <div className="flex flex-wrap gap-1.5">
        {primary.map((s) => (
          <SkillToggle
            key={s.id}
            name={s.name}
            on={selected.includes(s.id)}
            onClick={() => onToggle(s.id)}
          />
        ))}
        {extras.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-control border border-dashed border-line-strong px-3 text-sm text-ink-3 hover:bg-sunken hover:text-ink"
          >
            {showAll ? 'Fewer skills' : 'All skills'}
            <ChevronDownIcon
              className={cn('size-3.5 transition-transform duration-160', showAll && 'rotate-180')}
            />
          </button>
        ) : null}
      </div>
      {showAll && extras.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {extras.map((s) => (
            <SkillToggle
              key={s.id}
              name={s.name}
              on={selected.includes(s.id)}
              onClick={() => onToggle(s.id)}
            />
          ))}
        </div>
      ) : null}
    </Field>
  );
};

const WorkContextFields = ({
  kind,
  onKind,
  title,
  onTitle,
  when,
  onWhen,
  pickedDate,
  onPickedDate,
}: {
  readonly kind: InteractionKind;
  readonly onKind: (k: InteractionKind) => void;
  readonly title: string;
  readonly onTitle: (t: string) => void;
  readonly when: When;
  readonly onWhen: (w: When) => void;
  readonly pickedDate: string;
  readonly onPickedDate: (d: string) => void;
}) => (
  <Field>
    <Label>What was the work?</Label>
    <div className="flex flex-wrap gap-1.5">
      {QUICK_KINDS.filter((k) => INTERACTION_KINDS.includes(k)).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={kind === k}
          onClick={() => onKind(k)}
          className={cn(
            'inline-flex h-8.5 cursor-pointer items-center rounded-control border px-3 text-sm transition-[border-color,background-color,color] duration-160 ease-standard',
            kind === k
              ? 'border-primary bg-primary-soft font-medium text-primary-ink'
              : 'border-line bg-surface text-ink-2 hover:bg-sunken',
          )}
        >
          {kindLabel(k)}
        </button>
      ))}
    </div>
    <div className="mt-1.5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
      <Input
        aria-label="Short title (optional)"
        placeholder="Optional label, e.g. Retirement discovery call"
        value={title}
        maxLength={120}
        onChange={(e) => onTitle(e.target.value)}
      />
      <SegmentedControl
        type="single"
        value={when}
        onValueChange={(v) => v && onWhen(v as When)}
        aria-label="When"
      >
        <SegmentedItem value="today">Today</SegmentedItem>
        <SegmentedItem value="yesterday">Yesterday</SegmentedItem>
        <SegmentedItem value="pick">Date</SegmentedItem>
      </SegmentedControl>
    </div>
    {when === 'pick' ? (
      <Input
        type="date"
        aria-label="Date of work"
        min={daysAgoIso(LOG_WINDOW_DAYS)}
        max={todayIso()}
        value={pickedDate}
        onChange={(e) => onPickedDate(e.target.value)}
        className="mt-1.5 w-44"
      />
    ) : null}
  </Field>
);

const NoObserversBody = ({ onClose }: { readonly onClose: () => void }) => (
  <div className="grid gap-4">
    <p className="text-body text-ink-2">
      You do not have a leader or coach linked yet. Find a coach in the directory to start getting
      feedback on your client work.
    </p>
    <div className="flex justify-end gap-2">
      <Button variant="ghost" onClick={onClose}>
        Close
      </Button>
      <Button variant="primary" asChild onClick={onClose}>
        <Link to="/people">Find a coach</Link>
      </Button>
    </div>
  </div>
);

const ModeAndNoteFields = ({
  mode,
  onMode,
  note,
  onNote,
  privacy,
}: {
  readonly mode: ObservationMode;
  readonly onMode: (m: ObservationMode) => void;
  readonly note: string;
  readonly onNote: (n: string) => void;
  readonly privacy: { readonly held: boolean; readonly reasons: ReadonlyArray<string> };
}) => (
  <>
    <Field>
      <Label>How did they observe it?</Label>
      <SegmentedControl
        type="single"
        value={mode}
        onValueChange={(v) => v && onMode(v as ObservationMode)}
        className="flex-wrap"
      >
        {OBSERVATION_MODES.map((m) => (
          <SegmentedItem key={m} value={m}>
            {MODE_LABELS[m]}
          </SegmentedItem>
        ))}
      </SegmentedControl>
    </Field>
    <Field>
      <Label htmlFor="quick-req-note">Note for them (optional)</Label>
      <Textarea
        id="quick-req-note"
        rows={2}
        value={note}
        onChange={(e) => onNote(e.target.value)}
        placeholder="e.g. Tried pausing before showing numbers; curious how that landed."
      />
      <FieldHint>Describe what you did. Never include client names or account numbers.</FieldHint>
      {privacy.held ? (
        <AssistantNote>
          This appears to include client details ({privacy.reasons.join('; ').toLowerCase()}).
          Remove them before sending.
        </AssistantNote>
      ) : null}
    </Field>
  </>
);

/**
 * Unified one-step "Ask for feedback" dialog powered by Foldkit/Effect TEA
 * and POST /observations/request-quick, supporting optional planId & activityId linking.
 */
export const QuickRequestDialog = () => {
  const dialog = useLogDialog();
  const qc = useQueryClient();
  const [model, dispatch] = useFoldkit(() => pure(initialQuickRequestModel()), updateQuickRequest);
  const observersQuery = useQuery({
    ...queryOptions('observations', 'observers', undefined),
    enabled: dialog.open,
  });
  const devQuery = useQuery({
    ...queryOptions('development', 'mine', undefined),
    enabled: dialog.open,
  });
  const catalogQuery = useQuery({
    ...queryOptions('catalog', 'skills', { query: {} }),
    enabled: dialog.open,
  });

  const observers = observersQuery.data ?? [];
  const activePlans = devQuery.data?.activePlans ?? [];
  const focusSkills: ReadonlyArray<SkillRef> = [
    ...new Map(
      activePlans.flatMap((p) => p.skills.map((s) => [s.skill.id, s.skill] as const)),
    ).values(),
  ];
  const allSkills: ReadonlyArray<SkillRef> = (catalogQuery.data ?? []).map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    domain: s.domain,
    primaryAttribute: s.primaryAttribute,
  }));

  const activeObserver = model.observerId ?? observers[0]?.person.id ?? null;
  const selectedSkills =
    model.chosenSkills ?? pickDefaultSkills(dialog.skillId, focusSkills, allSkills);
  const resetAndClose = () => {
    dispatch({ _tag: 'Reset' });
    dialog.hide();
  };

  const privacy = quickRequestPrivacy(model);
  const canSend =
    activeObserver !== null && selectedSkills.length > 0 && !privacy.held && !model.submitting;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend || !activeObserver) return;
    const req = callEffect('observations', 'requestQuick', {
      payload: {
        observerId: activeObserver,
        ...(dialog.planId ? { planId: dialog.planId as PlanId } : {}),
        ...(dialog.activityId ? { activityId: dialog.activityId as ActivityId } : {}),
        skillIds: [...selectedSkills],
        kind: model.kind,
        title: model.title.trim() || null,
        occurredOn: quickRequestOccurredOn(model) as never,
        mode: model.mode,
        note: model.note.trim() || null,
      },
    }).pipe(Effect.tap(() => Effect.promise(() => qc.invalidateQueries())));
    dispatch({
      _tag: 'Submit',
      command: submitCommand(
        req,
        (view) => {
          toast.success(
            `Feedback request sent to ${view.observer.displayName.split(' ')[0]}. They will see it in their inbox.`,
          );
          dialog.hide();
        },
        (err) => {
          const msg = describeError(err);
          toast.error(msg);
          return msg;
        },
      ),
    });
  };

  return (
    <ResponsiveDialog
      open={dialog.open}
      onOpenChange={(o) =>
        o
          ? dialog.show({
              skillId: dialog.skillId,
              activityId: dialog.activityId,
              planId: dialog.planId,
            })
          : resetAndClose()
      }
      title="Ask for feedback"
      description="Choose who observed your work and which skills to evaluate."
    >
      {observersQuery.isPending ? (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-14" />
          <Skeleton className="h-24" />
        </div>
      ) : null}
      {!observersQuery.isPending && observers.length === 0 ? (
        <NoObserversBody onClose={resetAndClose} />
      ) : null}
      {!observersQuery.isPending && observers.length > 0 ? (
        <form className="grid gap-5" onSubmit={onSubmit}>
          <ObserverCards
            observers={observers}
            activeId={activeObserver}
            onSelect={(observerId) => dispatch({ _tag: 'SelectObserver', observerId })}
          />
          <SkillSelector
            focusSkills={focusSkills}
            allSkills={allSkills}
            selected={selectedSkills}
            onToggle={(skillId) =>
              dispatch({ _tag: 'ToggleSkill', skillId, current: selectedSkills })
            }
          />
          <WorkContextFields
            kind={model.kind}
            onKind={(kind) => dispatch({ _tag: 'SetKind', kind })}
            title={model.title}
            onTitle={(title) => dispatch({ _tag: 'SetTitle', title })}
            when={model.when}
            onWhen={(when) => dispatch({ _tag: 'SetWhen', when })}
            pickedDate={model.pickedDate}
            onPickedDate={(date) => dispatch({ _tag: 'SetPickedDate', date })}
          />
          <ModeAndNoteFields
            mode={model.mode}
            onMode={(mode) => dispatch({ _tag: 'SetMode', mode })}
            note={model.note}
            onNote={(note) => dispatch({ _tag: 'SetNote', note })}
            privacy={privacy}
          />
          {model.error ? (
            <p role="alert" className="text-body text-danger-ink">
              {model.error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" onClick={resetAndClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!canSend}>
              {model.submitting ? 'Sending...' : 'Send feedback request'}
            </Button>
          </div>
        </form>
      ) : null}
    </ResponsiveDialog>
  );
};
