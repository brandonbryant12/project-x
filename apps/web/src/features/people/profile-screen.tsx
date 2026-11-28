import type {
  BadgeReceiptView,
  PlanCardSummary,
  ProfileView,
  RecentObservationItem,
} from '@repo/api';
import { OBSERVATION_MODE_LABELS } from '@repo/domain';
import {
  AttributeRollupBar,
  BadgeSeal,
  Button,
  Card,
  cn,
  EmptyState,
  Field,
  FieldHint,
  Label,
  PersonAvatar,
  PLAN_TIER_META,
  PlanTierBadge,
  SectionLabel,
  SkillLevelTrack,
  Textarea,
  toast,
} from '@repo/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon, ArrowRightIcon, LockIcon, MessageSquarePlusIcon } from 'lucide-react';
import { useState } from 'react';
import { Page } from '@/components/page.tsx';
import { ResponsiveDialog } from '@/components/responsive-dialog.tsx';
import { queryOptions, useApiMutation } from '@/lib/api.ts';
import { formatDate, formatLongDate } from '@/lib/format.ts';
import { useSession } from '@/lib/session.ts';
import { DesignationsSection } from './designations.tsx';

const ProposeEngagementDialog = ({
  profile,
  open,
  onClose,
}: {
  readonly profile: ProfileView;
  readonly open: boolean;
  readonly onClose: () => void;
}) => {
  const session = useSession();
  const [note, setNote] = useState('');
  const iCoach = session.relations.isCoach;
  const first = profile.person.displayName.split(' ')[0];
  const propose = useApiMutation('support', 'proposeEngagement', {
    onSuccess: () => {
      toast.success(`Proposed. ${first} can accept or decline.`);
      onClose();
    },
  });
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={iCoach ? `Offer to coach ${first}` : `Ask ${first} to coach you`}
      description="Coaching carries no reporting relationship. Either of you can end it."
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          propose.mutate({
            payload: {
              coachId: iCoach ? session.person.id : profile.person.id,
              coacheeId: iCoach ? profile.person.id : session.person.id,
              note: note.trim() || null,
            },
          });
        }}
      >
        <Field>
          <Label htmlFor="engagement-note">What you would like to work on · optional</Label>
          <Textarea
            id="engagement-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <FieldHint>The proposal stays open for 14 days.</FieldHint>
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={propose.isPending}>
            Propose
          </Button>
        </div>
      </form>
    </ResponsiveDialog>
  );
};

/** Profile relation labels that make the viewer a designator (ADR 0020). */
const DESIGNATORS = new Set(['Your report', 'You coach them']);

const SharedWith = ({ text }: { readonly text: string }) => (
  <span className="inline-flex items-center gap-1.5 text-sm text-ink-3" title={text}>
    <LockIcon aria-hidden className="size-3.5" /> {text}
  </span>
);

const ProfilePlanCard = ({ plan }: { readonly plan: PlanCardSummary }) => {
  const tierMeta = PLAN_TIER_META[plan.tier];
  const scopeParts: Array<string> = [];
  if (plan.tier === 'strategic' && plan.attributes.length > 0) {
    scopeParts.push(`Attributes: ${plan.attributes.map((a) => a.name).join(', ')}`);
  } else if (plan.primarySkill) {
    scopeParts.push(`Primary: ${plan.primarySkill.name}`);
    if (plan.secondarySkills.length > 0) {
      scopeParts.push(`Secondary: ${plan.secondarySkills.map((s) => s.name).join(', ')}`);
    }
  }
  if (plan.targetRole) scopeParts.push(`Target role: ${plan.targetRole}`);

  return (
    <Link
      to="/plans/$planId"
      params={{ planId: plan.id }}
      className={cn(
        'group grid gap-2.5 rounded-card border border-line border-l-[3px] bg-surface p-5 shadow-card transition-[border-color,box-shadow] duration-180 ease-standard hover:border-line-strong hover:shadow-card-hover',
        tierMeta.borderLeftClass,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PlanTierBadge
          tier={plan.tier}
          horizon={
            plan.daysRemaining > 0
              ? `${formatDate(plan.periodStart)} to ${formatDate(plan.periodEnd)}`
              : `Ends ${formatDate(plan.periodEnd)}`
          }
        />
        <span className="text-sm text-ink-3 tabular">
          {plan.taskDone} of {plan.taskTotal} tasks · {plan.observationCountInPeriod} observations
        </span>
      </div>
      <div className="grid gap-1">
        <h3 className="font-display text-heading font-semibold text-ink group-hover:text-primary-ink group-hover:underline">
          {plan.title}
        </h3>
        {scopeParts.length > 0 ? (
          <p className="text-sm text-ink-2">{scopeParts.join(' · ')}</p>
        ) : null}
      </div>
      {plan.kpiSummary.headlineKpi ? (
        <p className="text-sm text-ink-3 tabular">
          KPI: {plan.kpiSummary.headlineKpi.name} ({plan.kpiSummary.headlineKpi.currentValue}
          {plan.kpiSummary.headlineKpi.unit === '%'
            ? '%'
            : ` ${plan.kpiSummary.headlineKpi.unit}`}{' '}
          / target {plan.kpiSummary.headlineKpi.targetValue}
          {plan.kpiSummary.headlineKpi.unit === '%' ? '%' : ` ${plan.kpiSummary.headlineKpi.unit}`})
        </p>
      ) : null}
    </Link>
  );
};

const ProfileAttributes = ({ attributes }: { readonly attributes: ProfileView['attributes'] }) => {
  if (attributes.length === 0) return null;
  return (
    <section className="grid gap-4" aria-labelledby="attributes-heading">
      <SectionLabel id="attributes-heading">Attributes</SectionLabel>
      <div className="grid gap-4 lg:grid-cols-2">
        {attributes.map((attr) => (
          <Card key={attr.attribute.id} className="p-5">
            <AttributeRollupBar
              name={attr.attribute.name}
              summary={attr.summary}
              readinessScore={attr.readinessScore}
              skillsMastered={attr.skillsMastered}
              totalSkills={attr.totalSkills}
              averageLevel={attr.averageLevel}
              recentDeltaPoints={attr.recentDeltaPoints}
              targetRoles={attr.targetRoles}
              action={
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/attributes/$slug" params={{ slug: attr.attribute.slug }}>
                    View <ArrowRightIcon className="size-3.5" />
                  </Link>
                </Button>
              }
            />
          </Card>
        ))}
      </div>
    </section>
  );
};

const SkillsInProgress = ({ progress }: { readonly progress: ProfileView['progress'] }) => {
  if (progress.length === 0) return null;
  return (
    <section className="grid gap-4" aria-labelledby="skills-progress-heading">
      <SectionLabel id="skills-progress-heading">Skills in progress</SectionLabel>
      <Card className="px-5">
        <ul className="divide-y divide-line">
          {progress.map((p) => {
            const primaryCrit = p.criteria[0];
            return (
              <li
                key={p.skill.id}
                className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] sm:items-center sm:gap-6"
              >
                <div className="grid gap-0.5">
                  <Link
                    to="/skills/$slug"
                    params={{ slug: p.skill.slug }}
                    className="text-body font-semibold text-ink transition-[color] duration-150 hover:text-primary-ink hover:underline"
                  >
                    {p.skill.name}
                  </Link>
                  <p className="text-sm text-ink-2">{p.nextStep}</p>
                </div>
                <SkillLevelTrack
                  heldLevels={p.heldLevels}
                  targetLevel={p.targetLevel}
                  currentObservations={primaryCrit?.current ?? 0}
                  requiredObservations={primaryCrit?.required ?? 0}
                  compact
                />
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
};

const ProfileBadges = ({
  profile,
  self,
  first,
}: {
  readonly profile: ProfileView;
  readonly self: boolean;
  readonly first: string;
}) => (
  <section className="grid gap-4" aria-labelledby="badges-heading">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <SectionLabel id="badges-heading">Badges</SectionLabel>
      <span className="text-sm text-ink-3">Visible to everyone</span>
    </div>
    {profile.badges.length > 0 ? (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {profile.badges.map((b) => (
          <Link
            key={b.id}
            to="/people/$id/badges/$badgeId"
            params={{ id: profile.person.id, badgeId: b.id }}
            className="group flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-180 ease-standard hover:border-line-strong hover:shadow-card-hover"
          >
            <BadgeSeal level={b.level as 2 | 3 | 4} domain={b.skill.domain} size={56} />
            <span className="grid gap-0.5">
              <span className="text-body font-semibold text-ink group-hover:text-primary-ink group-hover:underline">
                {b.skill.name}
              </span>
              <span className="text-sm font-medium text-medal-ink">{b.levelName}</span>
              <span className="text-sm text-ink-3 tabular">
                {formatDate(b.awardedAt, { year: 'numeric' })}
              </span>
            </span>
          </Link>
        ))}
      </div>
    ) : (
      <EmptyState>
        {self
          ? 'No badges yet. They come from signed observations across real client work.'
          : `${first} has no badges yet.`}
      </EmptyState>
    )}
  </section>
);

const RecentObservations = ({
  observations,
}: {
  readonly observations: ReadonlyArray<RecentObservationItem>;
}) => {
  if (observations.length === 0) return null;
  return (
    <section className="grid gap-4" aria-labelledby="obs-history-heading">
      <SectionLabel id="obs-history-heading">Recent observations</SectionLabel>
      <Card className="px-5">
        <ul className="divide-y divide-line">
          {observations.slice(0, 6).map((obs) => (
            <li key={obs.id} className="grid gap-2 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link
                  to="/observations/$id"
                  params={{ id: obs.id }}
                  className="text-body font-semibold text-ink transition-[color] duration-150 hover:text-primary-ink hover:underline"
                >
                  {obs.activityTitle}
                </Link>
                <span className="text-sm text-ink-3 tabular">
                  {formatDate(obs.occurredOn)} · {obs.observer.displayName}
                </span>
              </div>
              {obs.ratings.length > 0 ? (
                <p className="text-sm text-ink-2">
                  {obs.ratings
                    .map((r) => `${r.skill.name}${r.levelName ? ` (${r.levelName})` : ''}`)
                    .join(' · ')}
                </p>
              ) : null}
              {obs.narrativeVisible && obs.narrativeSaw ? (
                <blockquote className="max-w-prose border-l-2 border-primary pl-3.5 text-body text-ink-2">
                  {obs.narrativeSaw}
                </blockquote>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
};

export const ProfileScreen = ({ profile }: { readonly profile: ProfileView }) => {
  const session = useSession();
  const [proposing, setProposing] = useState(false);
  const self = session.person.id === profile.person.id;
  const first = profile.person.displayName.split(' ')[0] ?? profile.person.displayName;

  const devDetails = useQuery({
    ...queryOptions('development', 'of', { params: { id: profile.person.id } }),
    enabled: profile.developmentVisible,
  });
  const recentObservations = devDetails.data?.recentObservations ?? [];

  return (
    <Page>
      <div className="grid gap-10">
        <header className="flex flex-col gap-6 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-5">
            <PersonAvatar person={profile.person} size="lg" />
            <div className="grid gap-1">
              <h1 className="font-display text-display font-bold text-ink">
                {profile.person.displayName}
              </h1>
              <p className="text-body text-ink-2">
                {[profile.person.title, profile.businessFunction, profile.location]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {profile.relations.length > 0 ? (
                <p className="text-sm font-medium text-primary-ink">
                  {profile.relations.join(' · ')}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {profile.canProposeEngagement ? (
              <Button variant="secondary" onClick={() => setProposing(true)}>
                {session.relations.isCoach ? 'Offer coaching' : 'Ask to coach me'}
              </Button>
            ) : null}
            {profile.canObserve ? (
              <Button variant="primary" asChild>
                <Link to="/observations/new" search={{ for: profile.person.id }}>
                  <MessageSquarePlusIcon /> Give feedback
                </Link>
              </Button>
            ) : null}
          </div>
        </header>

        {profile.developmentVisible ? (
          <>
            <section className="grid gap-4" aria-labelledby="active-plans-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <SectionLabel id="active-plans-heading">Active development plans</SectionLabel>
                <SharedWith
                  text={
                    self
                      ? 'Shared with your coaches and leaders'
                      : `Visible to ${first}, their coaches, and leaders`
                  }
                />
              </div>
              {profile.activePlans.length > 0 ? (
                <div className="grid gap-4">
                  {profile.activePlans.map((plan) => (
                    <ProfilePlanCard key={plan.id} plan={plan} />
                  ))}
                </div>
              ) : (
                <EmptyState>
                  {self
                    ? 'No active development plans yet. Start a Point-in-Time, Tactical, or Strategic plan from Plans.'
                    : `${first} does not have any active plans right now.`}
                </EmptyState>
              )}
            </section>

            <ProfileAttributes attributes={profile.attributes} />

            <SkillsInProgress progress={profile.progress} />
          </>
        ) : null}

        <ProfileBadges profile={profile} self={self} first={first} />

        {profile.developmentVisible ? (
          <RecentObservations observations={recentObservations} />
        ) : null}

        {self || !session.features.designatedObservers ? null : (
          <DesignationsSection
            subject={profile.person}
            canDesignate={profile.relations.some((r) => DESIGNATORS.has(r))}
          />
        )}
      </div>

      <ProposeEngagementDialog
        profile={profile}
        open={proposing}
        onClose={() => setProposing(false)}
      />
    </Page>
  );
};

export const BadgeReceiptScreen = ({ receipt }: { readonly receipt: BadgeReceiptView }) => {
  const first = receipt.holder.displayName.split(' ')[0];
  return (
    <Page width="reading">
      <div className="grid gap-8">
        <Link
          to="/people/$id"
          params={{ id: receipt.holder.id }}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-ink-2 transition-[color] duration-150 hover:text-ink"
        >
          <ArrowLeftIcon className="size-4" /> {receipt.holder.displayName}
        </Link>

        <header className="flex flex-col items-start gap-5 border-b border-line pb-7 sm:flex-row sm:items-center">
          <BadgeSeal
            level={receipt.badge.level as 2 | 3 | 4}
            domain={receipt.badge.skill.domain}
            size={96}
          />
          <div className="grid gap-1">
            <h1 className="font-display text-display font-bold text-ink">
              {receipt.badge.skill.name}
            </h1>
            <p className="text-body font-semibold text-medal-ink">{receipt.badge.levelName}</p>
            <p className="text-sm text-ink-3 tabular">
              Earned by {receipt.holder.displayName} on {formatLongDate(receipt.badge.awardedAt)}
            </p>
          </div>
        </header>

        <p className="max-w-prose text-body text-ink-2">{receipt.facts}</p>

        <section className="grid gap-4" aria-labelledby="receipt-heading">
          <SectionLabel id="receipt-heading">How this badge was earned</SectionLabel>
          <Card className="px-5">
            <ol className="divide-y divide-line">
              {receipt.observations.map((o) => (
                <li key={o.id} className="grid gap-3 py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <PersonAvatar person={o.observer} size="sm" />
                    <span className="text-body font-semibold text-ink">
                      {o.observer.displayName}
                    </span>
                    <span className="text-sm text-ink-3 tabular">
                      {formatDate(o.occurredOn, { year: 'numeric' })} · {o.levelName} ·{' '}
                      {OBSERVATION_MODE_LABELS[o.mode]}
                    </span>
                  </div>
                  {o.narrativeSaw ? (
                    <blockquote className="max-w-prose border-l-2 border-primary pl-4 text-body text-ink">
                      {o.narrativeSaw}
                    </blockquote>
                  ) : null}
                </li>
              ))}
            </ol>
          </Card>
          {!receipt.narrativesVisible ? (
            <p className="text-body text-ink-3">
              Narratives are visible to {first}, their coaches, and their direct leader.
            </p>
          ) : null}
        </section>
      </div>
    </Page>
  );
};
