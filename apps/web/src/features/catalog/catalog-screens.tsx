import type {
  AttributeCard,
  AttributeDetail,
  BadgeView,
  CatalogInsights,
  SkillCard,
  SkillDetail,
  TemplateCard,
} from '@repo/api';
import {
  ATTRIBUTE_CATEGORY_LABELS,
  type AttributeCategory,
  type KpiTemplate,
  type PlanTier,
  type SkillId,
} from '@repo/domain';
import {
  AttributeRollupBar,
  BadgeSeal,
  Button,
  Card,
  cn,
  CriteriaChecklist,
  EmptyState,
  Input,
  NativeSelect,
  PersonChip,
  PlanTierBadge,
  SectionLabel,
  SegmentedControl,
  SegmentedItem,
  SkillLevelTrack,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@repo/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  CompassIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  TargetIcon,
  XIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Page, PageHeader } from '@/components/page.tsx';
import { useLogDialog } from '@/components/shell/log-dialog-context.tsx';
import { queryOptions } from '@/lib/api.ts';
import { domainLabel, formatDate, kindLabel, levelName } from '@/lib/format.ts';
import { useSession } from '@/lib/session.ts';
import { SkillPlaybooksSection } from './playbook-section.tsx';
import { SkillStudioDialog } from './skill-studio-dialog.tsx';

export type SkillsViewTab = 'attributes' | 'skills' | 'badges';
type StandingFilter = 'all' | 'in_plan' | 'almost' | 'opportunity';

const categoryLabel = (category: AttributeCategory) =>
  ATTRIBUTE_CATEGORY_LABELS[category] ?? category;

const directionHint = (kpi: KpiTemplate) =>
  kpi.direction === 'lower_is_better' ? 'Lower is better' : 'Higher is better';

const SearchInput = ({
  value,
  onChange,
  placeholder,
  label,
}: {
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly placeholder: string;
  readonly label: string;
}) => (
  <label className="relative block w-full sm:w-72">
    <SearchIcon
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
    />
    <Input
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={value ? 'pr-8 pl-9' : 'pl-9'}
    />
    {value ? (
      <button
        type="button"
        aria-label="Clear search"
        onClick={() => onChange('')}
        className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full p-1 text-ink-3 transition-[background-color,color] duration-150 hover:bg-sunken hover:text-ink"
      >
        <XIcon className="size-3.5" />
      </button>
    ) : null}
  </label>
);

const AttributeSkillRow = ({
  skill,
  expectedLevel,
}: {
  readonly skill: SkillCard;
  readonly expectedLevel: number;
}) => {
  const firstTier: PlanTier | undefined = skill.inPlanTiers[0];
  return (
    <li className="grid gap-3 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(220px,290px)] sm:items-center sm:gap-6">
      <div className="grid min-w-0 gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <Link
            to="/skills/$slug"
            params={{ slug: skill.slug }}
            className="text-body font-semibold text-ink transition-[color] duration-150 hover:text-primary-ink hover:underline"
          >
            {skill.name}
          </Link>
          {firstTier ? <PlanTierBadge tier={firstTier} variant="compact" /> : null}
        </div>
        <p className="text-sm text-ink-2">{skill.summary}</p>
        <p className="text-sm text-ink-3 tabular">
          {skill.holderCount} {skill.holderCount === 1 ? 'badge holder' : 'badge holders'} ·{' '}
          {skill.activeFocusCount} focusing
          {skill.resourceCount > 0 ? ` · ${skill.resourceCount} playbooks` : ''}
        </p>
      </div>
      <div className="grid gap-2">
        <SkillLevelTrack
          currentLevel={skill.myHighestLevel ?? 0}
          targetLevel={expectedLevel}
          currentObservations={skill.myCurrent}
          requiredObservations={skill.myRequired}
          compact
        />
        <div className="flex items-center justify-end gap-3 text-sm">
          <Link
            to="/skills/$slug"
            params={{ slug: skill.slug }}
            className="font-medium text-ink-2 transition-[color] duration-150 hover:text-ink hover:underline"
          >
            Indicators
          </Link>
          {!skill.inMyPlan ? (
            <Link
              to="/plans/new"
              search={{ tier: 'tactical', skillId: skill.id }}
              className="font-medium text-primary-ink transition-[color] duration-150 hover:underline"
            >
              Start plan
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  );
};

const AttributeMapCard = ({ attribute }: { readonly attribute: AttributeCard }) => {
  const [expanded, setExpanded] = useState(true);
  const expectedBySkill = new Map(
    attribute.myProgress.skills.map((s) => [s.skill.id, s.expectedLevel]),
  );

  return (
    <Card className="p-5 md:p-6">
      <AttributeRollupBar
        name={attribute.name}
        summary={attribute.summary}
        readinessScore={attribute.myProgress.readinessScore}
        skillsMastered={attribute.myProgress.skillsMastered}
        totalSkills={attribute.myProgress.totalSkills}
        averageLevel={attribute.myProgress.averageLevel}
        recentDeltaPoints={attribute.myProgress.recentDeltaPoints}
        targetRoles={attribute.targetRoles}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/attributes/$slug" params={{ slug: attribute.slug }}>
                Details <ArrowRightIcon className="size-3.5" />
              </Link>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link to="/plans/new" search={{ tier: 'strategic', attributeId: attribute.id }}>
                <CompassIcon className="size-3.5 text-tier-strategic" />
                Start strategic plan
              </Link>
            </Button>
          </div>
        }
      >
        <div className="grid gap-1">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="flex min-h-9 cursor-pointer items-center justify-between gap-2 text-left text-sm font-medium text-ink-2 transition-[color] duration-150 hover:text-ink"
          >
            <span>
              {attribute.skills.length}{' '}
              {attribute.skills.length === 1 ? 'constituent skill' : 'constituent skills'} ·{' '}
              {categoryLabel(attribute.category)}
            </span>
            <ChevronDownIcon
              aria-hidden
              className={cn(
                'size-4 text-ink-3 transition-[transform] duration-180 ease-standard',
                expanded && 'rotate-180',
              )}
            />
          </button>
          {expanded ? (
            <ul className="divide-y divide-line">
              {attribute.skills.map((skill) => (
                <AttributeSkillRow
                  key={skill.id}
                  skill={skill}
                  expectedLevel={expectedBySkill.get(skill.id) ?? 3}
                />
              ))}
            </ul>
          ) : null}
        </div>
      </AttributeRollupBar>
    </Card>
  );
};

const SkillCatalogCard = ({ skill }: { readonly skill: SkillCard }) => {
  const firstTier: PlanTier | undefined = skill.inPlanTiers[0];
  const parentAttribute = skill.primaryAttribute ?? skill.attributes[0] ?? null;
  const highest = skill.myHighestLevel ?? 0;

  return (
    <Card className="flex flex-col justify-between gap-4 p-5 transition-[border-color,box-shadow] duration-180 ease-standard hover:border-line-strong hover:shadow-card-hover">
      <div className="grid gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <Link
              to="/skills/$slug"
              params={{ slug: skill.slug }}
              className="font-display text-heading font-semibold text-ink transition-[color] duration-150 hover:text-primary-ink hover:underline"
            >
              {skill.name}
            </Link>
            <p className="text-sm text-ink-3">
              {domainLabel(skill.domain)}
              {parentAttribute ? (
                <>
                  {' · '}
                  <Link
                    to="/attributes/$slug"
                    params={{ slug: parentAttribute.slug }}
                    className="text-ink-2 transition-[color] duration-150 hover:text-primary-ink hover:underline"
                  >
                    {parentAttribute.name}
                  </Link>
                </>
              ) : null}
            </p>
          </div>
          {highest >= 2 ? (
            <BadgeSeal
              level={highest as 2 | 3 | 4}
              domain={skill.domain}
              size={40}
              label={`${skill.name} ${levelName(highest)}`}
            />
          ) : null}
        </div>

        <p className="text-body text-ink-2">{skill.summary}</p>

        <SkillLevelTrack
          currentLevel={highest}
          currentObservations={skill.myCurrent}
          requiredObservations={skill.myRequired}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-sm">
        <span className="text-ink-3 tabular">
          {skill.holderCount} {skill.holderCount === 1 ? 'badge holder' : 'badge holders'} ·{' '}
          {skill.activeFocusCount} focusing
        </span>
        <div className="flex items-center gap-3">
          {firstTier ? (
            <PlanTierBadge tier={firstTier} variant="compact" />
          ) : (
            <Link
              to="/plans/new"
              search={{ skillId: skill.id }}
              className="font-medium text-primary-ink transition-[color] duration-150 hover:underline"
            >
              Start plan
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
};

const EarnedBadges = ({
  pending,
  badges,
  userId,
}: {
  readonly pending: boolean;
  readonly badges: ReadonlyArray<BadgeView>;
  readonly userId: string;
}) => {
  if (pending) return <p className="text-body text-ink-3">Loading your badges...</p>;
  if (badges.length > 0) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {badges.map((badge) => (
          <Link
            key={badge.id}
            to="/people/$id/badges/$badgeId"
            params={{ id: userId, badgeId: badge.id }}
            className="group flex items-center gap-4 rounded-card border border-line bg-surface p-5 shadow-card transition-[border-color,box-shadow] duration-180 ease-standard hover:border-line-strong hover:shadow-card-hover"
          >
            <BadgeSeal level={badge.level as 2 | 3 | 4} domain={badge.skill.domain} size={56} />
            <div className="grid min-w-0 gap-0.5">
              <span className="truncate text-body font-semibold text-ink group-hover:text-primary-ink group-hover:underline">
                {badge.skill.name}
              </span>
              <span className="text-sm font-medium text-medal-ink">{badge.levelName}</span>
              <span className="text-sm text-ink-3 tabular">
                Earned {formatDate(badge.awardedAt, { year: 'numeric' })}
              </span>
            </div>
          </Link>
        ))}
      </div>
    );
  }
  return (
    <EmptyState
      title="No badges earned yet"
      action={
        <Button variant="primary" size="sm" asChild>
          <Link to="/plans/new">Start a plan</Link>
        </Button>
      }
    >
      Badges unlock automatically when eligible observers sign observations showing a skill
      consistently in real work.
    </EmptyState>
  );
};

const MyBadgesView = ({ userId }: { readonly userId: string }) => {
  const profile = useQuery(queryOptions('people', 'profile', { params: { id: userId as never } }));
  const home = useQuery(queryOptions('support', 'home', undefined));
  const badges = profile.data?.badges ?? [];
  const tryNextTime = home.data?.tryNextTime ?? null;

  return (
    <div className="grid gap-8">
      {tryNextTime ? (
        <Card className="grid gap-2 border-l-[3px] border-l-primary p-5">
          <h2 className="font-display text-heading font-semibold text-ink">Try next time</h2>
          <p className="max-w-prose text-body text-ink">{tryNextTime.sentence}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-3">
            <span>
              From {tryNextTime.observer.displayName} · {formatDate(tryNextTime.signedAt)}
            </span>
            <Link
              to="/observations/$id"
              params={{ id: tryNextTime.observationId }}
              className="font-medium text-primary-ink hover:underline"
            >
              Read observation
            </Link>
          </div>
        </Card>
      ) : null}

      <section className="grid gap-4" aria-labelledby="earned-badges-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <SectionLabel id="earned-badges-heading">
            Earned badges{badges.length > 0 ? ` (${badges.length})` : ''}
          </SectionLabel>
          <span className="text-sm text-ink-3">
            Verified from signed observations across your work
          </span>
        </div>

        <EarnedBadges pending={profile.isPending} badges={badges} userId={userId} />
      </section>
    </div>
  );
};

const matchesSkillSearch = (
  skill: SkillCard,
  opts: {
    readonly q: string;
    readonly attributeId: string;
    readonly standing: StandingFilter;
    readonly lackingIds: ReadonlySet<SkillId>;
  },
) => {
  if (
    opts.attributeId &&
    skill.primaryAttribute?.id !== opts.attributeId &&
    !skill.attributes.some((a) => a.id === opts.attributeId)
  ) {
    return false;
  }
  if (opts.standing === 'in_plan' && !skill.inMyPlan) return false;
  if (opts.standing === 'almost') {
    const remaining = skill.myRequired - skill.myCurrent;
    if (!(skill.myRequired > 0 && remaining === 1 && (skill.myHighestLevel ?? 0) < 4)) {
      return false;
    }
  }
  if (
    opts.standing === 'opportunity' &&
    !opts.lackingIds.has(skill.id) &&
    skill.signal !== 'scarce'
  ) {
    return false;
  }
  if (opts.q.trim()) {
    const needle = opts.q.trim().toLowerCase();
    const hay =
      `${skill.name} ${skill.summary} ${skill.outcome} ${skill.attributes.map((a) => a.name).join(' ')} ${skill.tags.join(' ')}`.toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  return true;
};

const AttributesPanel = ({
  attributes,
  onClearSearch,
}: {
  readonly attributes: ReadonlyArray<AttributeCard>;
  readonly onClearSearch: () => void;
}) => {
  if (attributes.length === 0) {
    return (
      <EmptyState>
        No attributes match that search.{' '}
        <button
          type="button"
          onClick={onClearSearch}
          className="cursor-pointer font-medium text-primary-ink hover:underline"
        >
          Clear search
        </button>
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-5">
      {attributes.map((attr) => (
        <AttributeMapCard key={attr.id} attribute={attr} />
      ))}
    </div>
  );
};

const SkillsPanel = ({
  skills,
  attributes,
  attributeFilter,
  onAttributeFilter,
  standing,
  onStanding,
  onReset,
}: {
  readonly skills: ReadonlyArray<SkillCard>;
  readonly attributes: ReadonlyArray<AttributeCard>;
  readonly attributeFilter: string;
  readonly onAttributeFilter: (next: string) => void;
  readonly standing: StandingFilter;
  readonly onStanding: (next: StandingFilter) => void;
  readonly onReset: () => void;
}) => (
  <div className="grid gap-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <NativeSelect
          aria-label="Filter by attribute"
          value={attributeFilter}
          onChange={(e) => onAttributeFilter(e.target.value)}
          className="w-full sm:w-56"
        >
          <option value="">All attributes</option>
          {attributes.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
        <SegmentedControl
          type="single"
          value={standing}
          onValueChange={(v) => v && onStanding(v as StandingFilter)}
          aria-label="Filter by standing"
          className="flex-wrap"
        >
          <SegmentedItem value="all">All</SegmentedItem>
          <SegmentedItem value="in_plan">In my plans</SegmentedItem>
          <SegmentedItem value="almost">Close to unlocking</SegmentedItem>
          <SegmentedItem value="opportunity">Firm opportunity</SegmentedItem>
        </SegmentedControl>
      </div>
      <span className="text-sm text-ink-3 tabular">{skills.length} shown</span>
    </div>

    {skills.length > 0 ? (
      <div className="grid gap-4 md:grid-cols-2">
        {skills.map((skill) => (
          <SkillCatalogCard key={skill.id} skill={skill} />
        ))}
      </div>
    ) : (
      <EmptyState>
        No skills match those filters.{' '}
        <button
          type="button"
          onClick={onReset}
          className="cursor-pointer font-medium text-primary-ink hover:underline"
        >
          Reset filters
        </button>
      </EmptyState>
    )}
  </div>
);

export const SkillsScreen = ({
  skills,
  attributes,
  insights,
  tab = 'attributes',
  onTab,
}: {
  readonly skills: ReadonlyArray<SkillCard>;
  readonly attributes: ReadonlyArray<AttributeCard>;
  readonly insights: CatalogInsights;
  readonly tab?: SkillsViewTab;
  readonly onTab?: (next: SkillsViewTab) => void;
}) => {
  const session = useSession();
  const navigate = useNavigate();
  const [localTab, setLocalTab] = useState<SkillsViewTab>(tab);
  const activeTab = onTab ? tab : localTab;
  const setTab = (next: SkillsViewTab) => {
    if (onTab) onTab(next);
    else setLocalTab(next);
  };

  const [q, setQ] = useState('');
  const [attributeFilter, setAttributeFilter] = useState('');
  const [standing, setStanding] = useState<StandingFilter>('all');
  const [authoring, setAuthoring] = useState(false);

  const canAuthor =
    session.grants.includes('tenant_admin') || session.grants.includes('program_owner');
  const lackingIds = new Set(insights.lackingSkillIds);

  const filteredAttributes = attributes.filter((attr) => {
    if (!q.trim()) return true;
    const needle = q.trim().toLowerCase();
    const hay =
      `${attr.name} ${attr.summary} ${attr.targetRoles.join(' ')} ${attr.skills.map((s) => `${s.name} ${s.summary}`).join(' ')}`.toLowerCase();
    return hay.includes(needle);
  });

  const filteredSkills = skills.filter((s) =>
    matchesSkillSearch(s, { q, attributeId: attributeFilter, standing, lackingIds }),
  );

  return (
    <Page>
      <div className="grid gap-8">
        <PageHeader
          title="Skills and attributes"
          description="See how firm skills roll up into broader attributes, track your current level, and turn any gap into a development plan."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {canAuthor ? (
                <Button variant="secondary" onClick={() => setAuthoring(true)}>
                  <PlusIcon /> New skill
                </Button>
              ) : null}
              <Button variant="primary" asChild>
                <Link to="/plans/new">
                  <TargetIcon /> Start a plan
                </Link>
              </Button>
            </div>
          }
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl
            type="single"
            value={activeTab}
            onValueChange={(v) => v && setTab(v as SkillsViewTab)}
            aria-label="Skills view"
          >
            <SegmentedItem value="attributes">By attribute</SegmentedItem>
            <SegmentedItem value="skills">All skills ({skills.length})</SegmentedItem>
            <SegmentedItem value="badges">My badges</SegmentedItem>
          </SegmentedControl>

          {activeTab !== 'badges' ? (
            <SearchInput
              value={q}
              onChange={setQ}
              label="Search attributes or skills"
              placeholder="Search attributes or skills..."
            />
          ) : null}
        </div>

        {activeTab === 'attributes' ? (
          <AttributesPanel attributes={filteredAttributes} onClearSearch={() => setQ('')} />
        ) : null}

        {activeTab === 'skills' ? (
          <SkillsPanel
            skills={filteredSkills}
            attributes={attributes}
            attributeFilter={attributeFilter}
            onAttributeFilter={setAttributeFilter}
            standing={standing}
            onStanding={setStanding}
            onReset={() => {
              setQ('');
              setAttributeFilter('');
              setStanding('all');
            }}
          />
        ) : null}

        {activeTab === 'badges' ? <MyBadgesView userId={session.person.id} /> : null}
      </div>

      {authoring ? (
        <SkillStudioDialog
          open
          onClose={() => setAuthoring(false)}
          onSaved={(created) =>
            void navigate({ to: '/skills/$slug', params: { slug: created.slug } })
          }
        />
      ) : null}
    </Page>
  );
};

export const AttributeScreen = ({ attribute }: { readonly attribute: AttributeDetail }) => {
  const myDev = useQuery(queryOptions('development', 'mine', undefined));
  const activePlans = (myDev.data?.activePlans ?? []).filter((plan) =>
    plan.attributes.some((a) => a.id === attribute.id),
  );
  const expectedBySkill = new Map(
    attribute.myProgress.skills.map((s) => [s.skill.id, s.expectedLevel]),
  );

  return (
    <Page>
      <div className="grid gap-8">
        <div className="grid gap-4">
          <Link
            to="/skills"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-ink-2 transition-[color] duration-150 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Skills and attributes
          </Link>

          <Card className="border-t-[3px] border-t-tier-strategic p-5 md:p-6">
            <AttributeRollupBar
              name={attribute.name}
              summary={attribute.summary}
              readinessScore={attribute.myProgress.readinessScore}
              skillsMastered={attribute.myProgress.skillsMastered}
              totalSkills={attribute.myProgress.totalSkills}
              averageLevel={attribute.myProgress.averageLevel}
              recentDeltaPoints={attribute.myProgress.recentDeltaPoints}
              targetRoles={attribute.targetRoles}
              action={
                <Button variant="primary" asChild>
                  <Link to="/plans/new" search={{ tier: 'strategic', attributeId: attribute.id }}>
                    <CompassIcon /> Start a strategic plan
                  </Link>
                </Button>
              }
            />
          </Card>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="grid content-start gap-4" aria-labelledby="attr-skills">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <SectionLabel id="attr-skills">
                Constituent skills ({attribute.skills.length})
              </SectionLabel>
              <span className="text-sm text-ink-3">{categoryLabel(attribute.category)}</span>
            </div>

            <Card className="px-5">
              <ul className="divide-y divide-line">
                {attribute.skills.map((skill) => (
                  <AttributeSkillRow
                    key={skill.id}
                    skill={skill}
                    expectedLevel={expectedBySkill.get(skill.id) ?? 3}
                  />
                ))}
              </ul>
            </Card>
          </section>

          <aside className="grid content-start gap-6">
            <section className="grid gap-3" aria-labelledby="attr-plans">
              <SectionLabel id="attr-plans">Your active plans</SectionLabel>
              {activePlans.length > 0 ? (
                <Card className="divide-y divide-line">
                  {activePlans.map((plan) => (
                    <Link
                      key={plan.id}
                      to="/plans/$planId"
                      params={{ planId: plan.id }}
                      className="grid gap-1.5 px-5 py-4 transition-[background-color] duration-150 hover:bg-sunken/70"
                    >
                      <PlanTierBadge
                        tier={plan.tier}
                        horizon={
                          plan.daysRemaining > 0 ? `${plan.daysRemaining} days left` : 'Ending soon'
                        }
                      />
                      <span className="text-body font-semibold text-ink">{plan.title}</span>
                      <span className="text-sm text-ink-3 tabular">
                        {plan.taskDone} of {plan.taskTotal} tasks · {plan.observationCountInPeriod}{' '}
                        observations
                      </span>
                    </Link>
                  ))}
                </Card>
              ) : (
                <Card className="grid gap-3 p-5">
                  <p className="text-body text-ink-2">
                    You do not have an active strategic plan targeting {attribute.name} yet.
                  </p>
                  <Button variant="secondary" size="sm" asChild className="justify-self-start">
                    <Link to="/plans/new" search={{ tier: 'strategic', attributeId: attribute.id }}>
                      Start strategic plan
                    </Link>
                  </Button>
                </Card>
              )}
            </section>

            {attribute.recommendedKpis.length > 0 ? (
              <section className="grid gap-3" aria-labelledby="attr-kpis">
                <SectionLabel id="attr-kpis">Recommended KPIs</SectionLabel>
                <Card className="px-5">
                  <ul className="divide-y divide-line">
                    {attribute.recommendedKpis.map((kpi) => (
                      <li key={kpi.name} className="grid gap-0.5 py-3.5">
                        <span className="text-body font-medium text-ink">{kpi.name}</span>
                        <span className="text-sm text-ink-3">
                          Unit: {kpi.unit} · {directionHint(kpi)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            ) : null}

            {attribute.exemplars.length > 0 ? (
              <section className="grid gap-3" aria-labelledby="attr-exemplars">
                <SectionLabel id="attr-exemplars">Colleagues to learn from</SectionLabel>
                <Card className="px-5">
                  <ul className="divide-y divide-line">
                    {attribute.exemplars.map((ex) => (
                      <li key={ex.person.id} className="py-3">
                        <Link
                          to="/people/$id"
                          params={{ id: ex.person.id }}
                          className="flex items-center justify-between gap-3"
                        >
                          <PersonChip person={ex.person} />
                          <span className="text-sm text-ink-3 tabular">
                            {ex.skillsMastered}/{ex.totalSkills} skills
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            ) : null}
          </aside>
        </div>
      </div>
    </Page>
  );
};

const TemplateRow = ({ template }: { readonly template: TemplateCard }) => (
  <li className="grid gap-1.5 px-5 py-4">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-body font-semibold text-ink">{template.name}</h3>
      <span className="text-sm text-ink-3 tabular">
        {kindLabel(template.kind)}
        {template.typicalMinutes ? ` · about ${template.typicalMinutes} min` : ''}
      </span>
    </div>
    <p className="text-body text-ink-2">{template.description}</p>
    {template.suggestedSkills.length > 0 ? (
      <p className="text-sm text-ink-3">
        Skills: {template.suggestedSkills.map((s) => s.name).join(', ')}
      </p>
    ) : null}
    {template.observationTip ? (
      <p className="text-sm text-ink-3">
        <span className="font-medium text-ink-2">For the observer: </span>
        {template.observationTip}
      </p>
    ) : null}
  </li>
);

type SkillParentAttribute = SkillDetail['attributes'][number];

const parentAttributesOf = (skill: SkillDetail): ReadonlyArray<SkillParentAttribute> => {
  if (skill.attributes.length > 0) return skill.attributes;
  return skill.primaryAttribute ? [skill.primaryAttribute] : [];
};

const SkillHeader = ({
  skill,
  highest,
  parentAttributes,
  canAuthor,
  onEdit,
  onAskForFeedback,
}: {
  readonly skill: SkillDetail;
  readonly highest: number;
  readonly parentAttributes: ReadonlyArray<SkillParentAttribute>;
  readonly canAuthor: boolean;
  readonly onEdit: () => void;
  readonly onAskForFeedback: () => void;
}) => (
  <header className="flex flex-col gap-5 border-b border-line pb-7 lg:flex-row lg:items-end lg:justify-between">
    <div className="flex items-start gap-4">
      {highest >= 2 ? (
        <BadgeSeal
          level={highest as 2 | 3 | 4}
          domain={skill.domain}
          size={56}
          label={`${skill.name} ${levelName(highest)}`}
        />
      ) : null}
      <div className="grid gap-1.5">
        <h1 className="font-display text-display font-bold text-ink">{skill.name}</h1>
        <p className="max-w-2xl text-body text-ink-2">{skill.summary}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-3 tabular">
          <span>{domainLabel(skill.domain)}</span>
          {parentAttributes.length > 0 ? (
            <>
              <span>·</span>
              <span>
                Part of{' '}
                {parentAttributes.map((attr, idx) => (
                  <span key={attr.id}>
                    {idx > 0 ? ', ' : ''}
                    <Link
                      to="/attributes/$slug"
                      params={{ slug: attr.slug }}
                      className="font-medium text-primary-ink hover:underline"
                    >
                      {attr.name}
                    </Link>
                  </span>
                ))}
              </span>
            </>
          ) : null}
          <span>·</span>
          <span>
            {skill.holderCount} {skill.holderCount === 1 ? 'badge holder' : 'badge holders'}
          </span>
          <span>·</span>
          <span>{skill.activeFocusCount} focusing</span>
        </p>
      </div>
    </div>

    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {canAuthor ? (
        <Button variant="ghost" onClick={onEdit}>
          <PencilIcon /> Edit skill
        </Button>
      ) : null}
      <Button variant="secondary" asChild>
        <Link to="/plans/new" search={{ tier: 'tactical', skillId: skill.id }}>
          <TargetIcon /> Focus on this skill
        </Link>
      </Button>
      <Button variant="primary" onClick={onAskForFeedback}>
        <SendIcon /> Ask for feedback
      </Button>
    </div>
  </header>
);

const SkillLevelsSection = ({
  skill,
  highest,
}: {
  readonly skill: SkillDetail;
  readonly highest: number;
}) => (
  <section className="grid gap-4" aria-labelledby="levels-heading">
    <SectionLabel id="levels-heading">What each level looks like</SectionLabel>
    <Card className="p-5">
      <Tabs defaultValue={String(Math.min(4, Math.max(1, highest + 1)))}>
        <TabsList className="w-full flex-wrap">
          {skill.levels.map((l) => (
            <TabsTrigger key={l.level} value={String(l.level)}>
              {levelName(l.level)}
            </TabsTrigger>
          ))}
        </TabsList>
        {skill.levels.map((l) => (
          <TabsContent key={l.level} value={String(l.level)} className="pt-5">
            <p className="max-w-prose text-body font-medium text-ink">{l.summary}</p>
            <ul className="mt-4 grid gap-2.5">
              {l.indicators.map((i) => (
                <li key={i.id} className="flex gap-3 text-body text-ink-2">
                  <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  <span className="max-w-prose">{i.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-ink-3">
              These are the observable behaviors a coach or leader looks for.
            </p>
          </TabsContent>
        ))}
      </Tabs>
    </Card>
  </section>
);

const SkillTemplatesSection = ({ templates }: { readonly templates: SkillDetail['templates'] }) => (
  <section className="grid gap-3" aria-labelledby="templates-heading">
    <SectionLabel id="templates-heading">Real work that builds this</SectionLabel>
    {templates.length > 0 ? (
      <Card>
        <ul className="divide-y divide-line">
          {templates.map((t) => (
            <TemplateRow key={t.id} template={t} />
          ))}
        </ul>
      </Card>
    ) : (
      <p className="text-body text-ink-3">
        Any real client or team work can demonstrate this skill.
      </p>
    )}
  </section>
);

const SkillProgressAside = ({
  skill,
  highest,
  holders,
}: {
  readonly skill: SkillDetail;
  readonly highest: number;
  readonly holders: SkillDetail['holders'];
}) => (
  <>
    <section className="grid gap-3" aria-labelledby="standing-heading">
      <SectionLabel id="standing-heading">Your progress</SectionLabel>
      <Card className="grid gap-4 p-5">
        <SkillLevelTrack
          currentLevel={highest}
          targetLevel={skill.myProgress?.targetLevel ?? null}
          currentObservations={skill.myCurrent}
          requiredObservations={skill.myRequired}
        />
        {skill.myProgress && skill.myProgress.criteria.length > 0 ? (
          <div className="border-t border-line pt-4">
            <CriteriaChecklist
              criteria={skill.myProgress.criteria}
              nextStep={skill.myProgress.nextStep}
            />
          </div>
        ) : null}
        {skill.inPlanTiers.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-sm text-ink-3">Active in:</span>
            {skill.inPlanTiers.map((tier) => (
              <PlanTierBadge key={tier} tier={tier} variant="compact" />
            ))}
          </div>
        ) : null}
      </Card>
    </section>

    {skill.suggestedKpis.length > 0 ? (
      <section className="grid gap-3" aria-labelledby="skill-kpis-heading">
        <SectionLabel id="skill-kpis-heading">Suggested KPIs</SectionLabel>
        <Card className="px-5">
          <ul className="divide-y divide-line">
            {skill.suggestedKpis.map((kpi) => (
              <li key={kpi.name} className="grid gap-0.5 py-3.5">
                <span className="text-body font-medium text-ink">{kpi.name}</span>
                <span className="text-sm text-ink-3">
                  Unit: {kpi.unit} · {directionHint(kpi)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    ) : null}

    <section className="grid gap-3" aria-labelledby="learn-heading">
      <SectionLabel id="learn-heading">Colleagues you can learn from</SectionLabel>
      {holders.length > 0 ? (
        <Card className="px-5">
          <ul className="divide-y divide-line">
            {holders.map((h) => (
              <li key={h.person.id} className="py-3">
                <Link
                  to="/people/$id"
                  params={{ id: h.person.id }}
                  className="flex items-center justify-between gap-3"
                >
                  <PersonChip person={h.person} subtitle={h.levelName} />
                  <BadgeSeal
                    level={h.level as 2 | 3 | 4}
                    domain={skill.domain}
                    size={24}
                    label={h.levelName}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <p className="text-body text-ink-3">
          No one holds this badge yet. You could be the first in the firm.
        </p>
      )}
    </section>
  </>
);

export const SkillScreen = ({ skill }: { readonly skill: SkillDetail }) => {
  const session = useSession();
  const log = useLogDialog();
  const [editing, setEditing] = useState(false);

  const canAuthor =
    session.grants.includes('tenant_admin') || session.grants.includes('program_owner');
  const canEditResources = canAuthor || session.grants.includes('coach');
  const holders = skill.holders
    .filter((h) => h.person.id !== session.person.id)
    .toSorted((a, b) => b.level - a.level);
  const parentAttributes = parentAttributesOf(skill);
  const highest = skill.myHighestLevel ?? 0;

  return (
    <Page>
      <div className="grid gap-8">
        <div className="grid gap-4">
          <Link
            to="/skills"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-ink-2 transition-[color] duration-150 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Skills and attributes
          </Link>

          <SkillHeader
            skill={skill}
            highest={highest}
            parentAttributes={parentAttributes}
            canAuthor={canAuthor}
            onEdit={() => setEditing(true)}
            onAskForFeedback={() => log.show({ skillId: skill.id })}
          />
        </div>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid content-start gap-10">
            <SkillLevelsSection skill={skill} highest={highest} />
            <SkillPlaybooksSection skill={skill} canEdit={canEditResources} />

            <SkillTemplatesSection templates={skill.templates} />
          </div>

          <aside className="grid content-start gap-8">
            <SkillProgressAside skill={skill} highest={highest} holders={holders} />
          </aside>
        </div>
      </div>

      {editing ? (
        <SkillStudioDialog
          key={`${skill.id}-${skill.version}`}
          open
          onClose={() => setEditing(false)}
          skill={skill}
        />
      ) : null}
    </Page>
  );
};
