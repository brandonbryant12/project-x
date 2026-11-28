import type { CoachingView, EngagementView, SupportRow, TeamView } from '@repo/api';
import {
  Button,
  Card,
  EmptyState,
  PersonChip,
  PlanTierBadge,
  SectionLabel,
  SegmentedControl,
  SegmentedItem,
  StatusPill,
  toast,
} from '@repo/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { MessageSquarePlusIcon, UsersIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Page, PageHeader } from '@/components/page.tsx';
import { useApiMutation } from '@/lib/api.ts';
import { formatDate, relativeDays } from '@/lib/format.ts';
import { ENGAGEMENT_EVENT_LABEL, ENGAGEMENT_STATUS } from '@/lib/lifecycle-presentation.ts';
import { useSession } from '@/lib/session.ts';

export type CoachingTab = 'all' | 'reports' | 'coachees';

interface EnrichedSupportRow {
  readonly row: SupportRow;
  readonly relationship: 'Direct report' | 'Coachee' | 'Direct report · Coachee';
}

const observationStatus = (row: SupportRow) => {
  if (!row.lastObservedOn) return { label: 'Not observed yet', tone: 'warning' as const };
  const allRecent = row.coverage.length > 0 && row.coverage.every((c) => c.observedRecently);
  const label = `Observed ${relativeDays(row.lastObservedOn)}`;
  return { label, tone: allRecent ? ('success' as const) : ('neutral' as const) };
};

const ActivePlansCell = ({ row }: { readonly row: SupportRow }) => {
  if (row.activePlans.length === 0) {
    return <span className="text-sm text-ink-3">No active plans yet</span>;
  }
  return (
    <div className="grid gap-1.5">
      {row.activePlans.slice(0, 3).map((plan) => (
        <div key={plan.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <PlanTierBadge tier={plan.tier} variant="compact" />
          <Link
            to="/plans/$planId"
            params={{ planId: plan.id }}
            onClick={(e) => e.stopPropagation()}
            className="truncate font-medium text-ink transition-[color] duration-150 hover:text-primary-ink hover:underline"
          >
            {plan.title}
          </Link>
        </div>
      ))}
      {row.activePlans.length > 3 ? (
        <span className="text-sm text-ink-3 tabular">
          +{row.activePlans.length - 3} more active
        </span>
      ) : null}
    </div>
  );
};

/** Scannable coaching roster with active plans, observation coverage, and 1-click feedback. */
const SupportRoster = ({
  rows,
  caption,
  showRelationship,
}: {
  readonly rows: ReadonlyArray<EnrichedSupportRow>;
  readonly caption: string;
  readonly showRelationship: boolean;
}) => {
  const navigate = useNavigate();
  const open = (row: SupportRow) =>
    void navigate({ to: '/people/$id', params: { id: row.person.id } });

  return (
    <Card className="overflow-hidden">
      <table className="hidden w-full text-left md:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line bg-sunken/70 text-sm text-ink-3">
            <th className="px-5 py-3 font-medium">Advisor</th>
            <th className="px-4 py-3 font-medium">Active plans</th>
            <th className="px-4 py-3 font-medium">Latest observation</th>
            <th className="px-5 py-3 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ row, relationship }) => {
            const status = observationStatus(row);
            return (
              <tr
                key={row.person.id}
                onClick={() => open(row)}
                className="cursor-pointer align-middle transition-[background-color] duration-150 hover:bg-sunken/60"
              >
                <td className="px-5 py-4">
                  <Link
                    to="/people/$id"
                    params={{ id: row.person.id }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <PersonChip
                      person={row.person}
                      subtitle={
                        showRelationship
                          ? [relationship, row.person.title].filter(Boolean).join(' · ')
                          : row.person.title
                      }
                    />
                  </Link>
                </td>
                <td className="max-w-sm px-4 py-4">
                  <ActivePlansCell row={row} />
                </td>
                <td className="px-4 py-4">
                  <div className="grid gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusPill {...status} />
                    </div>
                    {row.waitingOnYou > 0 ? (
                      <Link
                        to="/feedback"
                        onClick={(e) => e.stopPropagation()}
                        className="text-sm font-medium text-primary-ink hover:underline"
                      >
                        {row.waitingOnYou}{' '}
                        {row.waitingOnYou === 1 ? 'request waiting' : 'requests waiting'}
                      </Link>
                    ) : null}
                  </div>
                </td>
                <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-2">
                    <Button size="sm" variant="ghost" asChild>
                      <Link to="/people/$id" params={{ id: row.person.id }}>
                        View profile
                      </Link>
                    </Button>
                    <Button size="sm" variant="secondary" asChild>
                      <Link to="/observations/new" search={{ for: row.person.id }}>
                        <MessageSquarePlusIcon /> Give feedback
                      </Link>
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <ul className="divide-y divide-line md:hidden">
        {rows.map(({ row, relationship }) => {
          const status = observationStatus(row);
          return (
            <li key={row.person.id} className="grid gap-3 px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <Link to="/people/$id" params={{ id: row.person.id }}>
                  <PersonChip
                    person={row.person}
                    subtitle={showRelationship ? relationship : row.person.title}
                  />
                </Link>
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/observations/new" search={{ for: row.person.id }}>
                    Give feedback
                  </Link>
                </Button>
              </div>
              <ActivePlansCell row={row} />
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill {...status} />
                {row.waitingOnYou > 0 ? (
                  <Link
                    to="/feedback"
                    className="text-sm font-medium text-primary-ink hover:underline"
                  >
                    {row.waitingOnYou} waiting on you
                  </Link>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};

const isPrimary = (a: string) => a === 'ACCEPT' || a === 'RESUME';

const EngagementCard = ({
  engagement,
  perspective,
}: {
  readonly engagement: EngagementView;
  readonly perspective: 'coach' | 'coachee';
}) => {
  const event = useApiMutation('support', 'engagementEvent', {
    onSuccess: (_d, v) => toast.success(`${ENGAGEMENT_EVENT_LABEL[v.payload.event] ?? 'Done'}.`),
  });
  const other = perspective === 'coach' ? engagement.coachee : engagement.coach;
  const send = (e: (typeof engagement.actions)[number]) =>
    event.mutate({ params: { id: engagement.id }, payload: { event: e } });
  const primary = engagement.actions.filter(isPrimary);
  const rest = engagement.actions.filter((a) => !isPrimary(a) && a !== 'EXPIRE');
  return (
    <Card className="grid gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/people/$id" params={{ id: other.id }}>
          <PersonChip
            person={other}
            subtitle={perspective === 'coach' ? 'You coach them' : 'Your coach'}
          />
        </Link>
        <StatusPill {...ENGAGEMENT_STATUS[engagement.status]} />
      </div>
      {engagement.note ? (
        <p className="max-w-prose border-l-2 border-primary pl-3.5 text-body text-ink-2">
          "{engagement.note}"
        </p>
      ) : null}
      {engagement.status === 'proposed' ? (
        <p className="text-sm text-ink-3 tabular">
          {engagement.proposedBy.id === other.id
            ? `${other.displayName.split(' ')[0]} proposed this`
            : 'You proposed this'}
          {engagement.expiresAt ? ` · open until ${formatDate(engagement.expiresAt)}` : ''}
        </p>
      ) : null}
      {engagement.actions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {primary.map((a) => (
            <Button
              key={a}
              size="sm"
              variant="primary"
              disabled={event.isPending}
              onClick={() => send(a)}
            >
              {ENGAGEMENT_EVENT_LABEL[a]}
            </Button>
          ))}
          {rest.map((a) => (
            <Button
              key={a}
              size="sm"
              variant="ghost"
              disabled={event.isPending}
              onClick={() => send(a)}
            >
              {ENGAGEMENT_EVENT_LABEL[a]}
            </Button>
          ))}
        </div>
      ) : null}
    </Card>
  );
};

type RosterSort = 'name' | 'waiting';

const ROSTER_EMPTY_COPY: Record<CoachingTab, string> = {
  all: 'No direct reports or coachees yet.',
  reports: 'Nobody reports to you in the directory yet.',
  coachees:
    'You are not coaching anyone yet. Offer coaching from someone’s profile in the Directory.',
};

const observedTime = (row: EnrichedSupportRow['row']) =>
  row.lastObservedOn ? new Date(row.lastObservedOn).getTime() : 0;

const sortRoster = (
  rows: ReadonlyArray<EnrichedSupportRow>,
  sort: RosterSort,
): ReadonlyArray<EnrichedSupportRow> => {
  if (sort === 'name') {
    return rows.toSorted((a, b) =>
      a.row.person.displayName.localeCompare(b.row.person.displayName),
    );
  }
  return rows.toSorted((a, b) => {
    if (b.row.waitingOnYou !== a.row.waitingOnYou) {
      return b.row.waitingOnYou - a.row.waitingOnYou;
    }
    return observedTime(a.row) - observedTime(b.row);
  });
};

const RosterSummary = ({ rows }: { readonly rows: ReadonlyArray<EnrichedSupportRow> }) => {
  const observed = rows.filter(({ row }) => row.lastObservedOn !== null).length;
  const totalWaiting = rows.reduce((acc, { row }) => acc + row.waitingOnYou, 0);
  return (
    <p id="roster-heading" className="text-sm text-ink-2 tabular">
      {observed} of {rows.length} observed
      {totalWaiting > 0 ? (
        <>
          {' · '}
          <Link to="/feedback" className="font-medium text-primary-ink hover:underline">
            {totalWaiting} {totalWaiting === 1 ? 'request' : 'requests'} waiting on you
          </Link>
        </>
      ) : (
        ' · No pending requests waiting on you'
      )}
    </p>
  );
};

const PendingInvitations = ({
  proposals,
  asCoach,
}: {
  readonly proposals: ReadonlyArray<EngagementView>;
  readonly asCoach: ReadonlyArray<EngagementView>;
}) => {
  if (proposals.length === 0) return null;
  return (
    <section className="grid gap-3" aria-labelledby="pending-invitations">
      <SectionLabel id="pending-invitations">
        Pending coaching invitations ({proposals.length})
      </SectionLabel>
      <div className="grid gap-4 md:grid-cols-2">
        {proposals.map((e) => (
          <EngagementCard
            key={e.id}
            engagement={e}
            perspective={asCoach.includes(e) ? 'coach' : 'coachee'}
          />
        ))}
      </div>
    </section>
  );
};

const YourCoaches = ({ coaches }: { readonly coaches: ReadonlyArray<EngagementView> }) => (
  <section className="grid gap-3" aria-labelledby="your-coaches">
    <SectionLabel id="your-coaches">Your coaches</SectionLabel>
    {coaches.length > 0 ? (
      <div className="grid gap-4 md:grid-cols-2">
        {coaches.map((e) => (
          <EngagementCard key={e.id} engagement={e} perspective="coachee" />
        ))}
      </div>
    ) : (
      <EmptyState
        action={
          <Button variant="secondary" size="sm" asChild>
            <Link to="/people">Browse directory</Link>
          </Button>
        }
      >
        You do not have an engaged coach yet. Find a colleague in the directory and ask them from
        their profile.
      </EmptyState>
    )}
  </section>
);

export const CoachingScreen = ({
  team,
  coaching,
  tab = 'all',
  onTab,
}: {
  readonly team: TeamView;
  readonly coaching: CoachingView;
  readonly tab?: CoachingTab;
  readonly onTab?: (next: CoachingTab) => void;
}) => {
  const session = useSession();
  const [localTab, setLocalTab] = useState<CoachingTab>(tab);
  const [sort, setSort] = useState<RosterSort>('name');

  const activeTab = onTab ? tab : localTab;
  const setTab = (next: CoachingTab) => {
    if (onTab) onTab(next);
    else setLocalTab(next);
  };

  const proposals = [...coaching.asCoach, ...coaching.asCoachee].filter(
    (e) => e.status === 'proposed',
  );
  const activeCoacheeRows = coaching.asCoach
    .filter((e) => e.status !== 'proposed')
    .flatMap((e) => (e.row ? [e.row] : []));
  const coaches = coaching.asCoachee.filter((e) => e.status !== 'proposed');

  const combinedRows = useMemo(() => {
    const byId = new Map<string, EnrichedSupportRow>();
    for (const row of team.rows) {
      byId.set(row.person.id, { row, relationship: 'Direct report' });
    }
    for (const row of activeCoacheeRows) {
      const existing = byId.get(row.person.id);
      if (existing) {
        byId.set(row.person.id, { row: existing.row, relationship: 'Direct report · Coachee' });
      } else {
        byId.set(row.person.id, { row, relationship: 'Coachee' });
      }
    }
    return [...byId.values()];
  }, [team.rows, activeCoacheeRows]);

  const reportRows: ReadonlyArray<EnrichedSupportRow> = team.rows.map((row) => ({
    row,
    relationship: 'Direct report',
  }));
  const coacheeRows: ReadonlyArray<EnrichedSupportRow> = activeCoacheeRows.map((row) => ({
    row,
    relationship: 'Coachee',
  }));

  const listByTab: Record<CoachingTab, ReadonlyArray<EnrichedSupportRow>> = {
    all: combinedRows,
    reports: reportRows,
    coachees: coacheeRows,
  };
  const currentList = listByTab[activeTab];
  const sortedRows = sortRoster(currentList, sort);

  return (
    <Page>
      <div className="grid gap-8">
        <PageHeader
          title="People I support"
          description="Track active development plans and coaching coverage across your direct reports and coachees. Never a ranking."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" asChild>
                <Link to="/people">
                  <UsersIcon /> Directory
                </Link>
              </Button>
              {session.relations.canObserve ? (
                <Button variant="primary" asChild>
                  <Link to="/observations/new">
                    <MessageSquarePlusIcon /> Give feedback
                  </Link>
                </Button>
              ) : null}
            </div>
          }
        />

        <PendingInvitations proposals={proposals} asCoach={coaching.asCoach} />

        {combinedRows.length > 0 || session.relations.canObserve ? (
          <section className="grid gap-4" aria-labelledby="roster-heading">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <SegmentedControl
                type="single"
                value={activeTab}
                onValueChange={(v) => v && setTab(v as CoachingTab)}
                aria-label="Filter supported people"
                className="flex-wrap justify-self-start"
              >
                <SegmentedItem value="all">All ({combinedRows.length})</SegmentedItem>
                <SegmentedItem value="reports">Direct reports ({reportRows.length})</SegmentedItem>
                <SegmentedItem value="coachees">
                  People I coach ({coacheeRows.length})
                </SegmentedItem>
              </SegmentedControl>

              <SegmentedControl
                type="single"
                value={sort}
                onValueChange={(v) => v && setSort(v as RosterSort)}
                aria-label="Sort roster"
                className="justify-self-start sm:justify-self-end"
              >
                <SegmentedItem value="name">A to Z</SegmentedItem>
                <SegmentedItem value="waiting">Needs attention</SegmentedItem>
              </SegmentedControl>
            </div>

            {currentList.length > 0 ? (
              <>
                <RosterSummary rows={currentList} />
                <SupportRoster
                  rows={sortedRows}
                  caption="People you support"
                  showRelationship={activeTab === 'all'}
                />
              </>
            ) : (
              <EmptyState>{ROSTER_EMPTY_COPY[activeTab]}</EmptyState>
            )}
          </section>
        ) : null}

        <YourCoaches coaches={coaches} />
      </div>
    </Page>
  );
};
