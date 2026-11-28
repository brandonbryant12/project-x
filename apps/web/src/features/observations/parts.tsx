import type { AdvisoryView, ObservationView, RatingView, SkillRef } from '@repo/api';
import {
  OBSERVATION_MODE_LABELS,
  type Level,
  type SkillId,
  type SkillIndicatorId,
  type SkillLevelDefinition,
} from '@repo/domain';
import {
  AssistantNote,
  AssistantPreRead,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  Field,
  FieldHint,
  IndicatorRow,
  Label,
  LevelMeter,
  LevelPicker,
  PersonChip,
  Pill,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SkillLevelTrack,
  Textarea,
  type PreReadFinding,
} from '@repo/ui';
import { useQuery } from '@tanstack/react-query';
import { ChevronDownIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { queryOptions } from '@/lib/api.ts';
import { formatLongDate, kindLabel, levelName } from '@/lib/format.ts';
import { BASIS_LABEL, basisSentence, EVIDENCE_STATUS } from '@/lib/lifecycle-presentation.ts';
import { MIN_SAW, type DraftRating } from './use-observation-draft.ts';

const relationLine = (view: ObservationView) =>
  basisSentence(
    view.basis,
    view.viewerRole,
    view.observer.displayName.split(' ')[0] ?? '',
    view.subject.displayName.split(' ')[0] ?? '',
  );

/** What happened: the account of the person observed, framed as theirs. */
export const EvidenceCard = ({
  view,
  showTitle = true,
}: {
  readonly view: ObservationView;
  readonly showTitle?: boolean;
}) => {
  const evidence = view.evidence;
  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <p className="text-sm text-ink-3 tabular">
          {kindLabel(view.interaction.kind)} · {formatLongDate(view.interaction.occurredOn)}
        </p>
        {showTitle ? (
          <h2 className="font-display text-heading font-semibold text-ink">
            {view.interaction.activityTitle}
          </h2>
        ) : null}
        <p className="text-body text-ink-2">
          {OBSERVATION_MODE_LABELS[view.mode]} · {relationLine(view)}
        </p>
      </div>
      {view.requestNote ? (
        <figure className="border-l-2 border-primary pl-4">
          <figcaption className="mb-1 text-sm text-ink-3">
            {view.requestedBy.displayName.split(' ')[0]}'s note to you
          </figcaption>
          <blockquote className="max-w-prose text-body text-ink">{view.requestNote}</blockquote>
        </figure>
      ) : null}
      {evidence ? (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-ink-3">
              In {view.subject.displayName.split(' ')[0]}'s words
            </p>
            {evidence.status !== 'available' ? (
              <Pill tone={EVIDENCE_STATUS[evidence.status].tone} dot>
                {EVIDENCE_STATUS[evidence.status].label}
              </Pill>
            ) : null}
          </div>
          {evidence.body ? (
            <p className="max-w-prose whitespace-pre-line text-body text-ink">{evidence.body}</p>
          ) : (
            <AssistantNote>
              {view.subject.displayName.split(' ')[0]}'s description is on hold for a privacy check
              and is not visible yet. They have been asked to revise it.
            </AssistantNote>
          )}
        </div>
      ) : (
        <p className="text-body text-ink-3">
          No written account. You started this from what you saw.
        </p>
      )}
    </section>
  );
};

const PRIVACY_LABEL = {
  hold: 'Held: it may include client details',
  escalate: 'Sent to an admin',
  nudge: 'Possible client details, not held',
} as const;

const privacyFindings = (advisory: ReadonlyArray<AdvisoryView>): Array<PreReadFinding> =>
  advisory.flatMap((a) =>
    a.status === 'completed' &&
    a.questionSet === 'privacy-screen' &&
    a.effect !== null &&
    a.effect !== 'none'
      ? [{ key: a.id, label: PRIVACY_LABEL[a.effect], outcome: 'unclear' as const }]
      : [],
  );

/** The automated privacy check, shown only when it found something. */
export const PreReadPanel = ({ advisory }: { readonly advisory: ReadonlyArray<AdvisoryView> }) => {
  const findings = privacyFindings(advisory);
  if (findings.length === 0) return null;
  return <AssistantPreRead findings={findings} state="ready" />;
};

export const NarrativeEditor = ({
  saw,
  next,
  onSaw,
  onNext,
  subjectFirstName,
  readOnly,
}: {
  readonly saw: string;
  readonly next: string;
  readonly onSaw: (v: string) => void;
  readonly onNext: (v: string) => void;
  readonly subjectFirstName: string;
  readonly readOnly: boolean;
}) => (
  <section className="grid gap-5">
    <Field>
      <Label htmlFor="narrative-saw">What did {subjectFirstName} do well?</Label>
      <Textarea
        id="narrative-saw"
        rows={4}
        readOnly={readOnly}
        value={saw}
        onChange={(e) => onSaw(e.target.value)}
        placeholder={`Describe a specific behavior you saw from ${subjectFirstName} and how it landed.`}
        className="min-h-32 text-body"
      />
      {saw.trim().length < MIN_SAW ? (
        <FieldHint className="tabular">
          {MIN_SAW - saw.trim().length} more characters to publish
        </FieldHint>
      ) : null}
    </Field>
    <Field>
      <Label htmlFor="narrative-next">One thing to try next time · optional</Label>
      <Textarea
        id="narrative-next"
        rows={2}
        readOnly={readOnly}
        value={next}
        onChange={(e) => onNext(e.target.value)}
        placeholder="One concrete thing to try next time"
        className="min-h-20 text-body"
      />
    </Field>
  </section>
);

/** One skill being rated: level first, then the optional indicators for that level. */
export const RatingEditor = ({
  skillName,
  levels,
  idPrefix,
  draft,
  onChange,
  onRemove,
  canRemove,
  compact,
  collapseIndicators = false,
}: {
  readonly skillName: string;
  readonly levels: ReadonlyArray<SkillLevelDefinition>;
  readonly idPrefix: string;
  readonly draft: DraftRating;
  readonly onChange: (next: DraftRating) => void;
  readonly onRemove: () => void;
  readonly canRemove: boolean;
  readonly compact: boolean;
  readonly collapseIndicators?: boolean;
}) => {
  const current = levels.find((l) => l.level === draft.level);
  const toggle = (id: SkillIndicatorId, on: boolean) =>
    onChange({
      ...draft,
      indicatorIds: on ? [...draft.indicatorIds, id] : draft.indicatorIds.filter((x) => x !== id),
    });
  const indicators =
    current && current.indicators.length > 0
      ? current.indicators.map((indicator) => (
          <IndicatorRow
            key={indicator.id}
            id={`${idPrefix}-${indicator.id}`}
            text={indicator.text}
            checked={draft.indicatorIds.includes(indicator.id)}
            onCheckedChange={(on) => toggle(indicator.id, on)}
          />
        ))
      : null;
  return (
    <section className="grid gap-4 rounded-card border border-line bg-surface p-4 shadow-card md:p-5">
      <header className="flex items-start gap-3">
        <LevelMeter level={draft.level} className="mt-1.5" />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-heading font-semibold text-ink">{skillName}</h3>
          <p className="text-sm text-ink-3">
            {draft.level ? levelName(draft.level) : 'Choose the level you saw'}
          </p>
        </div>
        {canRemove ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${skillName}`}
            onClick={onRemove}
          >
            <Trash2Icon />
          </Button>
        ) : null}
      </header>
      <LevelPicker
        name={`Level observed for ${skillName}`}
        value={draft.level}
        layout={compact ? 'list' : 'row'}
        onChange={(level: Level) => onChange({ ...draft, level })}
        descriptions={[1, 2, 3, 4].map((l) => levels.find((x) => x.level === l)?.summary ?? '')}
      />
      {indicators && collapseIndicators ? (
        <Collapsible>
          <CollapsibleTrigger className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-left text-sm text-ink-3">
            <span>
              What you saw at this level · optional
              {draft.indicatorIds.length > 0 ? ` · ${draft.indicatorIds.length} ticked` : ''}
            </span>
            <ChevronDownIcon className="size-4 transition-[transform] duration-180 group-data-[state=open]:rotate-180" />
          </CollapsibleTrigger>
          <CollapsibleContent className="grid gap-1">{indicators}</CollapsibleContent>
        </Collapsible>
      ) : null}
      {indicators && !collapseIndicators ? (
        <div className="grid gap-1">
          <p className="text-sm text-ink-3">What you saw at this level · optional</p>
          {indicators}
        </div>
      ) : null}
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-body text-ink-2 md:min-h-0">
        <input
          type="checkbox"
          className="size-4 shrink-0 accent-(--color-primary)"
          checked={!draft.credit}
          onChange={(e) => onChange({ ...draft, credit: !e.target.checked })}
        />
        Coaching note only (do not count toward a skill badge)
      </label>
    </section>
  );
};

/** Add one more skill from the catalog (an observation rates up to three). */
export const AddSkill = ({
  exclude,
  onAdd,
}: {
  readonly exclude: ReadonlyArray<SkillId>;
  readonly onAdd: (skill: SkillRef) => void;
}) => {
  const [open, setOpen] = useState(false);
  const skills = useQuery({ ...queryOptions('catalog', 'skills', { query: {} }), enabled: open });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="justify-self-start">
          <PlusIcon /> Add a skill
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <Command>
          <CommandInput placeholder="Find a skill" />
          <CommandList>
            <CommandEmpty>No skills match.</CommandEmpty>
            {(skills.data ?? [])
              .filter((s) => !exclude.includes(s.id))
              .map((s) => (
                <CommandItem
                  key={s.id}
                  value={s.name}
                  onSelect={() => {
                    onAdd({
                      id: s.id,
                      slug: s.slug,
                      name: s.name,
                      domain: s.domain,
                      primaryAttribute: s.primaryAttribute,
                    });
                    setOpen(false);
                  }}
                >
                  {s.name}
                </CommandItem>
              ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

/** A signed or read-only rating rendered with unified SkillLevelTrack. */
export const RatingRead = ({ rating }: { readonly rating: RatingView }) => {
  const ticked = rating.levels
    .flatMap((l) => l.indicators)
    .filter((i) => rating.indicatorIds.includes(i.id));
  const summary = rating.level
    ? `${levelName(rating.level)}${rating.credit ? '' : ' · Feedback only'}`
    : 'No level selected';
  return (
    <div className="grid gap-3 py-4 first:pt-0 last:pb-0">
      <div className="grid gap-2">
        <p className="text-body font-semibold text-ink">{rating.skill.name}</p>
        <SkillLevelTrack currentLevel={rating.level ?? 0} progressLabel={summary} />
      </div>
      {ticked.length > 0 ? (
        <ul className="grid gap-1.5">
          {ticked.map((i) => (
            <li key={i.id} className="flex gap-2.5 text-body text-ink-2">
              <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-primary" />
              <span>{i.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

export const PeopleLine = ({ view }: { readonly view: ObservationView }) => (
  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
    <PersonChip person={view.subject} subtitle="Observed" />
    <PersonChip person={view.observer} subtitle={BASIS_LABEL[view.basis]} />
  </div>
);
