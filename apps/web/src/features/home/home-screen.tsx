import type { FeedItem, HomeView, QueueItem } from '@repo/api';
import {
  BadgeSeal,
  Button,
  Card,
  DueLabel,
  KpiProgressRow,
  PersonAvatar,
  PersonChip,
  SectionLabel,
  SkillLevelTrack,
} from '@repo/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, PlusIcon, SparklesIcon } from 'lucide-react';
import { useState } from 'react';
import { FirstRunStep, ObserverFirstRun, ProgramHealthCard } from '@/components/first-run.tsx';
import { Page } from '@/components/page.tsx';
import { ServerLink } from '@/components/server-link.tsx';
import { useLogDialog } from '@/components/shell/log-dialog-context.tsx';
import { RequestObservationDialog } from '@/features/feedback-requests/request-observation-dialog.tsx';
import { PlanCard } from '@/features/plans/plan-card.tsx';
import { formatDate, greeting, humanizeDates, relativeDays } from '@/lib/format.ts';
import { useSession } from '@/lib/session.ts';

const firstName = (name: string) => name.split(' ')[0] ?? name;

const homeSubtitle = (home: HomeView, waiting: number) => {
  const parts: Array<string> = [];
  if (home.activePlans.length > 0) {
    parts.push(
      `${home.activePlans.length} active ${home.activePlans.length === 1 ? 'plan' : 'plans'}`,
    );
  }
  if (waiting > 0) {
    parts.push(`${waiting} ${waiting === 1 ? 'item' : 'items'} waiting on you`);
  }
  if (parts.length > 0) return parts.join(' · ');
  return 'Track development plans, measurable KPIs, and real coaching feedback.';
};

const QueueRow = ({
  item,
  onRequest,
}: {
  readonly item: QueueItem;
  readonly onRequest: (id: string) => void;
}) => {
  const isPrimary =
    item.kind === 'sign_observation' ||
    item.kind === 'continue_draft' ||
    item.kind === 'request_observation' ||
    item.kind === 'kpi_checkin_due';

  const action =
    item.kind === 'request_observation' ? (
      <Button size="sm" variant="primary" onClick={() => onRequest(item.id)}>
        {item.actionLabel}
      </Button>
    ) : (
      <Button size="sm" variant={isPrimary ? 'primary' : 'secondary'} asChild>
        <ServerLink href={item.href}>{item.actionLabel}</ServerLink>
      </Button>
    );

  return (
    <li className="flex flex-wrap items-center gap-3.5 px-5 py-4">
      {item.person ? (
        <PersonAvatar person={item.person} size="md" />
      ) : (
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-ink"
        >
          <span className="size-2.5 rounded-full bg-primary" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium text-ink">{item.title}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink-3">
          <span>{item.relation}</span>
          {item.detail ? (
            <span className="min-w-0 truncate">· {humanizeDates(item.detail)}</span>
          ) : null}
          {item.dueAt ? <DueLabel dueAt={item.dueAt} /> : null}
        </p>
      </div>
      {action}
    </li>
  );
};

const FeedRow = ({ item }: { readonly item: FeedItem }) => {
  if (item.kind === 'signed_about_you' && item.observer) {
    return (
      <li className="grid gap-3 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <PersonAvatar person={item.observer} size="xs" />
            <span className="text-body font-medium text-ink">{item.observer.displayName}</span>
            <span className="text-sm text-ink-3">· {relativeDays(item.at)}</span>
          </div>
          <span className="text-sm font-medium text-primary-ink">
            {item.skill.name} · {item.levelName}
          </span>
        </div>
        {item.quote ? (
          <blockquote className="narrative border-l-2 border-primary pl-3.5 text-ink">
            “{item.quote}”
          </blockquote>
        ) : null}
        <div>
          <ServerLink
            href={item.href}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary-ink hover:underline"
          >
            Read full feedback <ArrowRightIcon className="size-3.5" />
          </ServerLink>
        </div>
      </li>
    );
  }

  if (item.kind === 'read_by_subject') {
    return (
      <li className="flex items-center gap-3.5 px-5 py-4">
        <PersonAvatar person={item.person} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-body text-ink">
            <span className="font-medium">{firstName(item.person.displayName)}</span> read your
            feedback on <span className="font-medium">{item.skill.name}</span>
          </p>
          <p className="text-sm text-ink-3">
            {item.levelName} · {relativeDays(item.at)}
          </p>
        </div>
        <ServerLink
          href={item.href}
          className="text-sm font-medium text-primary-ink hover:underline"
        >
          View
        </ServerLink>
      </li>
    );
  }

  const self = item.kind === 'badge_earned';
  return (
    <li className="flex items-center gap-3.5 bg-medal-soft/55 px-5 py-4">
      <BadgeSeal level={item.level as 2 | 3} domain={item.skill.domain} size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-body text-ink">
          {self ? 'You earned ' : `${item.person.displayName} earned `}
          <span className="font-semibold">
            {item.skill.name} ({item.levelName})
          </span>
        </p>
        <p className="text-sm text-ink-3">{relativeDays(item.at)}</p>
      </div>
      <ServerLink href={item.href} className="text-sm font-medium text-medal-ink hover:underline">
        How this was earned
      </ServerLink>
    </li>
  );
};

const CoachingTeamPanel = ({ home }: { readonly home: HomeView }) => {
  const hasSupport = home.coaches.length > 0 || home.leader !== null;
  return (
    <section className="grid gap-3" aria-labelledby="coaching-team">
      <SectionLabel id="coaching-team">Your coaching team</SectionLabel>
      <Card className="grid gap-4 p-4">
        {hasSupport ? (
          <div className="grid gap-3">
            {home.coaches.map((c) => (
              <Link
                key={c.id}
                to="/people/$id"
                params={{ id: c.id }}
                className="-m-1.5 rounded-control p-1.5 transition-colors duration-160 hover:bg-sunken"
              >
                <PersonChip person={c} subtitle="Your coach" />
              </Link>
            ))}
            {home.leader ? (
              <Link
                to="/people/$id"
                params={{ id: home.leader.id }}
                className="-m-1.5 rounded-control p-1.5 transition-colors duration-160 hover:bg-sunken"
              >
                <PersonChip person={home.leader} subtitle="Your leader" />
              </Link>
            ) : null}
          </div>
        ) : (
          <p className="text-body text-ink-2">
            No coach linked yet. Browse the directory to connect with a peer coach.
          </p>
        )}
        <div className="flex flex-wrap gap-4 border-t border-line pt-3 text-sm">
          <Link to="/coaching" className="font-medium text-primary-ink hover:underline">
            Manage coaching
          </Link>
          <Link to="/people" className="text-ink-3 hover:text-ink hover:underline">
            Directory
          </Link>
        </div>
      </Card>
    </section>
  );
};

const RightRail = ({ home, observer }: { readonly home: HomeView; readonly observer: boolean }) => (
  <aside className="grid content-start gap-6">
    {/* KPI Momentum across active plans */}
    {home.kpiHighlights.length > 0 ? (
      <section className="grid gap-3" aria-labelledby="kpi-momentum">
        <div className="flex items-baseline justify-between gap-2">
          <SectionLabel id="kpi-momentum">KPI momentum</SectionLabel>
          <Link
            to={'/plans' as '/'}
            className="text-sm font-medium text-primary-ink hover:underline"
          >
            All plans
          </Link>
        </div>
        <Card className="divide-y divide-line px-4 py-1">
          {home.kpiHighlights.slice(0, 3).map((kpi) => (
            <Link
              key={kpi.id}
              to={`/plans/${kpi.planId}` as '/'}
              className="block transition-opacity duration-160 hover:opacity-85"
            >
              <KpiProgressRow
                name={kpi.name}
                subtitle={kpi.planTitle}
                unit={kpi.unit}
                baselineValue={kpi.baselineValue}
                currentValue={kpi.currentValue}
                targetValue={kpi.targetValue}
                direction={kpi.direction}
                progressPercent={kpi.progressPercent}
                status={kpi.status}
                compact
              />
            </Link>
          ))}
        </Card>
      </section>
    ) : null}

    {/* Try Next Time coaching cue */}
    {home.tryNextTime ? (
      <section className="grid gap-3" aria-labelledby="try-next-time">
        <SectionLabel id="try-next-time">Try next time</SectionLabel>
        <Card className="grid gap-2.5 border-l-4 border-l-primary bg-primary-soft/35 p-4">
          <p className="text-body text-ink">“{home.tryNextTime.sentence}”</p>
          <Link
            to="/observations/$id"
            params={{ id: home.tryNextTime.observationId }}
            className="text-sm text-ink-3 hover:text-ink hover:underline"
          >
            From {home.tryNextTime.observer.displayName} · {formatDate(home.tryNextTime.signedAt)}
          </Link>
        </Card>
      </section>
    ) : null}

    {/* Skills 1 observation away from unlocking a badge */}
    {home.almostUnlockedSkills.length > 0 ? (
      <section className="grid gap-3" aria-labelledby="close-to-unlock">
        <SectionLabel id="close-to-unlock">Close to unlocking</SectionLabel>
        <Card className="divide-y divide-line px-4 py-1">
          {home.almostUnlockedSkills.slice(0, 3).map((p) => {
            const primary = p.criteria[0];
            return (
              <div key={p.skill.id} className="grid gap-2 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/skills/${p.skill.slug}` as '/'}
                    className="truncate text-body font-medium text-ink hover:text-primary-ink hover:underline"
                  >
                    {p.skill.name}
                  </Link>
                  <SparklesIcon className="size-4 shrink-0 text-primary" aria-hidden />
                </div>
                <SkillLevelTrack
                  heldLevels={p.heldLevels}
                  targetLevel={p.targetLevel}
                  currentObservations={primary?.current ?? 0}
                  requiredObservations={primary?.required ?? 0}
                  compact
                />
              </div>
            );
          })}
        </Card>
      </section>
    ) : null}

    {/* Observers: people worth observing this week */}
    {observer && home.toObserve.length > 0 ? (
      <section className="grid gap-3" aria-labelledby="suggested-observe">
        <SectionLabel id="suggested-observe">Suggested to observe</SectionLabel>
        <Card className="divide-y divide-line">
          {home.toObserve.map((s) => (
            <div key={s.person.id} className="flex items-center gap-3 px-4 py-3.5">
              <PersonAvatar person={s.person} size="sm" />
              <div className="min-w-0 flex-1">
                <ServerLink
                  href={s.href}
                  className="block truncate text-body font-medium text-ink hover:underline"
                >
                  {s.person.displayName}
                </ServerLink>
                <p className="text-sm text-ink-3">{s.sentence}</p>
              </div>
              <Link
                to="/observations/new"
                search={{ for: s.person.id }}
                className="shrink-0 text-sm font-medium text-primary-ink hover:underline"
              >
                Observe
              </Link>
            </div>
          ))}
        </Card>
      </section>
    ) : null}

    <CoachingTeamPanel home={home} />
  </aside>
);

/**
 * Daylight Studio Home Command Center: opens directly into live content with
 * Needs Your Attention, 3-tier Active Development Plans, Recent Feedback,
 * and a right-rail KPI & coaching momentum panel.
 */
export const HomeScreen = ({ home }: { readonly home: HomeView }) => {
  const [requesting, setRequesting] = useState<string | null>(null);
  const session = useSession();
  const log = useLogDialog();
  const waiting = home.needsYouTotal;
  const observer = session.relations.canObserve;

  const showOnboarding = home.activePlans.length === 0 && !home.programHealth;
  const showObserverFirstRun =
    observer &&
    home.activePlans.length === 0 &&
    waiting === 0 &&
    home.toObserve.length === 0 &&
    home.recently.length === 0;

  return (
    <Page>
      <div className="grid content-start gap-8">
        <header className="flex flex-col gap-3 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid gap-1">
            <h1 className="font-display text-display font-bold tracking-[-0.03em] text-ink">
              {greeting()}, {home.firstName}
            </h1>
            <p className="text-body text-ink-2">{homeSubtitle(home, waiting)}</p>
          </div>
          <Button variant="secondary" asChild>
            <Link to={'/plans/new' as '/'}>
              <PlusIcon /> New plan
            </Link>
          </Button>
        </header>

        {home.programHealth ? <ProgramHealthCard health={home.programHealth} /> : null}

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid content-start gap-8">
            {/* Needs your attention */}
            {home.needsYou.length > 0 ? (
              <section className="grid gap-3" aria-labelledby="waiting-heading">
                <div className="flex items-baseline justify-between gap-2">
                  <SectionLabel id="waiting-heading">Needs your attention</SectionLabel>
                  {home.needsYouTotal > home.needsYou.length ? (
                    <Link
                      to={'/feedback' as '/'}
                      className="text-sm font-medium text-primary-ink hover:underline"
                    >
                      See all {home.needsYouTotal}
                    </Link>
                  ) : null}
                </div>
                <Card>
                  <ul className="divide-y divide-line">
                    {home.needsYou.map((item) => (
                      <QueueRow
                        key={`${item.kind}-${item.id}`}
                        item={item}
                        onRequest={setRequesting}
                      />
                    ))}
                  </ul>
                </Card>
              </section>
            ) : null}

            {/* Active Development Plans across all 3 tiers */}
            {home.activePlans.length > 0 ? (
              <section className="grid gap-4" aria-labelledby="active-plans-heading">
                <div className="flex items-baseline justify-between gap-2">
                  <SectionLabel id="active-plans-heading">Active development plans</SectionLabel>
                  <Link
                    to={'/plans' as '/'}
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary-ink hover:underline"
                  >
                    All plans <ArrowRightIcon className="size-3.5" />
                  </Link>
                </div>
                <div className="grid gap-4">
                  {home.activePlans.map((plan) => (
                    <PlanCard key={plan.id} plan={plan} compact />
                  ))}
                </div>
              </section>
            ) : null}

            {showObserverFirstRun ? <ObserverFirstRun /> : null}
            {!showObserverFirstRun && showOnboarding ? (
              <FirstRunStep leader={home.leader} coaches={home.coaches} />
            ) : null}

            {/* Recent Coaching Feedback */}
            <section className="grid gap-3" aria-labelledby="recent-feedback-heading">
              <div className="flex items-baseline justify-between gap-2">
                <SectionLabel id="recent-feedback-heading">Recent coaching feedback</SectionLabel>
                <Link
                  to={'/feedback' as '/'}
                  className="text-sm font-medium text-primary-ink hover:underline"
                >
                  Open feedback hub
                </Link>
              </div>
              {home.recently.length > 0 ? (
                <Card className="overflow-hidden">
                  <ul className="divide-y divide-line">
                    {home.recently.map((item) => (
                      <FeedRow key={`${item.kind}-${item.href}-${item.at}`} item={item} />
                    ))}
                  </ul>
                </Card>
              ) : (
                <Card className="grid gap-2 p-5 text-body text-ink-2">
                  <p className="font-medium text-ink">No feedback recorded yet</p>
                  <p>
                    After your next client meeting or review,{' '}
                    <button
                      type="button"
                      onClick={() => log.show()}
                      className="cursor-pointer font-medium text-primary-ink underline-offset-2 hover:underline"
                    >
                      ask for feedback
                    </button>{' '}
                    so your coach or leader can share notes that advance your plans.
                  </p>
                </Card>
              )}
            </section>
          </div>

          <RightRail home={home} observer={observer} />
        </div>
      </div>

      <RequestObservationDialog interactionId={requesting} onClose={() => setRequesting(null)} />
    </Page>
  );
};
