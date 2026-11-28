import type { AttributeCard, SkillCard } from '@repo/api';
import { PLAN_TIER_CONFIG, type Level, type PlanSkillRole, type PlanTier } from '@repo/domain';
import {
  Button,
  Card,
  cn,
  Field,
  Input,
  Label,
  NativeSelect,
  PLAN_TIER_META,
  PlanTierBadge,
  Skeleton,
  Textarea,
} from '@repo/ui';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { levelName } from '@/lib/format.ts';
import { KpiBuilder } from './plan-builder-kpis.tsx';
import {
  toggleAttribute,
  toggleSkill,
  updateSkill,
  type DraftSkill,
  type PlanDraft,
  type UpdateDraft,
} from './plan-draft.ts';

const skillPickerHeading = (tier: PlanTier) => {
  if (tier === 'point_in_time') return 'Choose 1 target skill';
  if (tier === 'tactical') return 'Choose 1 primary skill and up to 2 secondary skills';
  return 'Confirm skills in this Strategic plan (2 to 6)';
};

const isAlmost = (skill: SkillCard) =>
  skill.myRequired > 0 && skill.myRequired - skill.myCurrent === 1;

const PeriodFields = ({
  draft,
  update,
  idSuffix,
  className,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
  readonly idSuffix: string;
  readonly className: string;
}) => (
  <div className={className}>
    <Field>
      <Label htmlFor={`builder-start${idSuffix}`}>Start date</Label>
      <Input
        id={`builder-start${idSuffix}`}
        type="date"
        value={draft.periodStart}
        onChange={(e) => {
          const periodStart = e.target.value;
          update((d) => ({ ...d, periodStart }));
        }}
      />
    </Field>
    <Field>
      <Label htmlFor={`builder-end${idSuffix}`}>Target end date</Label>
      <Input
        id={`builder-end${idSuffix}`}
        type="date"
        value={draft.periodEnd}
        onChange={(e) => {
          const periodEnd = e.target.value;
          update((d) => ({ ...d, periodEnd }));
        }}
      />
    </Field>
  </div>
);

const PlanBasicsCard = ({
  draft,
  update,
  titlePlaceholder,
  onChangeTier,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
  readonly titlePlaceholder: string;
  readonly onChangeTier: () => void;
}) => (
  <Card className={cn('grid gap-5 border-l-4 p-6', PLAN_TIER_META[draft.tier].borderLeftClass)}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <PlanTierBadge tier={draft.tier} />
      <button
        type="button"
        onClick={onChangeTier}
        className="cursor-pointer text-sm font-medium text-primary-ink hover:underline"
      >
        Change plan type
      </button>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      <Field>
        <Label htmlFor="builder-title">Plan title</Label>
        <Input
          id="builder-title"
          value={draft.title}
          onChange={(e) => {
            const title = e.target.value;
            update((d) => ({ ...d, title }));
          }}
          placeholder={titlePlaceholder}
          maxLength={120}
        />
      </Field>
      {draft.tier === 'strategic' ? (
        <Field>
          <Label htmlFor="builder-role">Target role or expertise goal</Label>
          <Input
            id="builder-role"
            value={draft.targetRole}
            onChange={(e) => {
              const targetRole = e.target.value;
              update((d) => ({ ...d, targetRole }));
            }}
            placeholder="e.g. Senior Wealth Advisor"
            maxLength={120}
          />
        </Field>
      ) : (
        <PeriodFields
          draft={draft}
          update={update}
          idSuffix=""
          className="grid grid-cols-2 gap-3"
        />
      )}
    </div>
    {draft.tier === 'strategic' ? (
      <PeriodFields
        draft={draft}
        update={update}
        idSuffix="-s"
        className="grid max-w-md grid-cols-2 gap-3"
      />
    ) : null}
    <Field>
      <Label htmlFor="builder-intent">What outcome do you want? (optional)</Label>
      <Textarea
        id="builder-intent"
        rows={2}
        value={draft.intent}
        onChange={(e) => {
          const intent = e.target.value;
          update((d) => ({ ...d, intent }));
        }}
        placeholder="Describe what will look different in your client work or leadership."
        maxLength={600}
      />
    </Field>
  </Card>
);

const AttributePicker = ({
  draft,
  update,
  attributes,
  pending,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
  readonly attributes: ReadonlyArray<AttributeCard>;
  readonly pending: boolean;
}) => {
  const maxAttributes = PLAN_TIER_CONFIG[draft.tier].maxAttributes;
  return (
    <section className="grid gap-3" aria-labelledby="attr-picker-heading">
      <div>
        <h2 id="attr-picker-heading" className="font-display text-heading font-semibold text-ink">
          Select 1 to 2 Attributes to build
        </h2>
        <p className="text-body text-ink-2">
          Attributes roll up multiple related skills and track readiness toward your next role.
        </p>
      </div>
      {pending ? (
        <Skeleton className="h-28" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {attributes.map((attr) => {
            const active = draft.attributeIds.includes(attr.id);
            const disabled = !active && draft.attributeIds.length >= maxAttributes;
            return (
              <button
                key={attr.id}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => update((d) => toggleAttribute(d, attr))}
                className={cn(
                  'grid cursor-pointer gap-2 rounded-card border p-4 text-left transition-[border-color,background-color] duration-160 ease-standard disabled:cursor-not-allowed disabled:opacity-55',
                  active
                    ? 'border-tier-strategic bg-tier-strategic-soft/50 ring-1 ring-tier-strategic/30'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-body font-semibold text-ink">{attr.name}</span>
                  <span className="text-sm font-medium text-tier-strategic-ink tabular">
                    {attr.myProgress.readinessScore}% ready
                  </span>
                </div>
                <p className="text-sm text-ink-2">{attr.summary}</p>
                <p className="text-sm text-ink-3">
                  Skills: {attr.skills.map((s) => s.name).join(', ')}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

const SkillPickerRow = ({
  skill,
  entry,
  tier,
  maxed,
  update,
}: {
  readonly skill: SkillCard;
  readonly entry: DraftSkill | undefined;
  readonly tier: PlanTier;
  readonly maxed: boolean;
  readonly update: UpdateDraft;
}) => (
  <div
    className={cn(
      'flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-160',
      entry ? 'bg-primary-soft/35' : 'bg-surface',
    )}
  >
    <button
      type="button"
      disabled={maxed}
      onClick={() => update((d) => toggleSkill(d, skill))}
      className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left disabled:cursor-not-allowed disabled:opacity-55"
    >
      <span
        aria-hidden
        className={cn(
          'mt-0.5 grid size-5 shrink-0 place-items-center rounded-[5px] border',
          entry ? 'border-primary bg-primary text-primary-fg' : 'border-line-strong bg-surface',
        )}
      >
        {entry ? <CheckIcon className="size-3.5" /> : null}
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="text-body font-medium text-ink">{skill.name}</span>
        <span className="text-sm text-ink-2">{skill.summary}</span>
        <span className="text-sm text-ink-3 tabular">
          {skill.myHighestLevel ? `Currently Level ${skill.myHighestLevel}` : 'Not yet earned'}
          {isAlmost(skill) ? ' · 1 observation away from next level' : ''}
        </span>
      </span>
    </button>

    {entry ? (
      <div className="flex flex-wrap items-center gap-2">
        {tier !== 'point_in_time' ? (
          <NativeSelect
            aria-label={`Role for ${skill.name}`}
            value={entry.role}
            onChange={(e) => {
              const role = e.target.value as PlanSkillRole;
              update((d) => updateSkill(d, skill.id, { role }));
            }}
            className="h-8.5 w-32 text-sm"
          >
            <option value="primary">Primary</option>
            <option value="secondary">Secondary</option>
          </NativeSelect>
        ) : null}
        <NativeSelect
          aria-label={`Target level for ${skill.name}`}
          value={entry.targetLevel}
          onChange={(e) => {
            const targetLevel = Number(e.target.value) as Level;
            update((d) => updateSkill(d, skill.id, { targetLevel }));
          }}
          className="h-8.5 w-44 text-sm"
        >
          {[2, 3, 4].map((l) => (
            <option key={l} value={l}>
              Goal: {levelName(l)}
            </option>
          ))}
        </NativeSelect>
      </div>
    ) : null}
  </div>
);

const SkillPicker = ({
  draft,
  update,
  skills,
  pending,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
  readonly skills: ReadonlyArray<SkillCard>;
  readonly pending: boolean;
}) => {
  const [skillSearch, setSkillSearch] = useState('');
  const maxTotalSkills = PLAN_TIER_CONFIG[draft.tier].maxTotalSkills;

  const visibleSkills = useMemo(() => {
    const q = skillSearch.trim().toLowerCase();
    return skills
      .filter(
        (s) =>
          q.length === 0 || s.name.toLowerCase().includes(q) || s.summary.toLowerCase().includes(q),
      )
      .toSorted((a, b) => {
        const almostDiff = Number(isAlmost(b)) - Number(isAlmost(a));
        return almostDiff || a.name.localeCompare(b.name);
      });
  }, [skills, skillSearch]);

  return (
    <section className="grid gap-3" aria-labelledby="skill-picker-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="skill-picker-heading"
            className="font-display text-heading font-semibold text-ink"
          >
            {skillPickerHeading(draft.tier)}
          </h2>
          <p className="text-sm text-ink-3 tabular">
            {draft.skills.length} of {maxTotalSkills} selected
          </p>
        </div>
        <Input
          aria-label="Filter skills"
          placeholder="Filter skills..."
          value={skillSearch}
          onChange={(e) => setSkillSearch(e.target.value)}
          className="w-full sm:w-60"
        />
      </div>

      {pending ? (
        <Skeleton className="h-36" />
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {visibleSkills.map((skill) => {
            const entry = draft.skills.find((s) => s.skillId === skill.id);
            const maxed =
              !entry && draft.tier !== 'point_in_time' && draft.skills.length >= maxTotalSkills;
            return (
              <SkillPickerRow
                key={skill.id}
                skill={skill}
                entry={entry}
                tier={draft.tier}
                maxed={maxed}
                update={update}
              />
            );
          })}
        </Card>
      )}
    </section>
  );
};

/** Step 2: title, dates, attributes, skills and KPIs, tailored to the chosen tier. */
export const ScopeStep = ({
  draft,
  update,
  skills,
  attributes,
  skillsPending,
  attributesPending,
  titlePlaceholder,
  compositionError,
  onBack,
  onContinue,
}: {
  readonly draft: PlanDraft;
  readonly update: UpdateDraft;
  readonly skills: ReadonlyArray<SkillCard>;
  readonly attributes: ReadonlyArray<AttributeCard>;
  readonly skillsPending: boolean;
  readonly attributesPending: boolean;
  readonly titlePlaceholder: string;
  readonly compositionError: { readonly message: string } | null;
  readonly onBack: () => void;
  readonly onContinue: () => void;
}) => (
  <div className="grid gap-7">
    <PlanBasicsCard
      draft={draft}
      update={update}
      titlePlaceholder={titlePlaceholder}
      onChangeTier={onBack}
    />

    {draft.tier === 'strategic' ? (
      <AttributePicker
        draft={draft}
        update={update}
        attributes={attributes}
        pending={attributesPending}
      />
    ) : null}

    <SkillPicker draft={draft} update={update} skills={skills} pending={skillsPending} />

    {draft.tier !== 'point_in_time' ? (
      <KpiBuilder draft={draft} update={update} skills={skills} attributes={attributes} />
    ) : null}

    {compositionError ? (
      <p role="alert" className="text-body font-medium text-warning-ink">
        {compositionError.message}
      </p>
    ) : null}

    <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeftIcon /> Back
      </Button>
      <Button variant="primary" disabled={compositionError !== null} onClick={onContinue}>
        Continue to starter tasks <ArrowRightIcon />
      </Button>
    </div>
  </div>
);
