import type { AiUsageView, AuditEventView, PersonCard } from '@repo/api';
import { BadgeSeal, Card, EmptyState, Input, NativeSelect, PersonChip } from '@repo/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { SearchIcon } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Page, PageHeader } from '@/components/page.tsx';
import { queryOptions } from '@/lib/api.ts';
import { formatDate, levelName } from '@/lib/format.ts';

/** People and skill search: find colleagues and badge holders across the firm. */
export const PeopleScreen = () => {
  const [q, setQ] = useState('');
  const [skillId, setSkillId] = useState('');
  const deferred = useDeferredValue(q);
  const skills = useQuery(queryOptions('catalog', 'skills', { query: {} }));
  const people = useQuery(
    queryOptions('people', 'search', {
      query: {
        ...(deferred ? { q: deferred } : {}),
        ...(skillId ? { skillId: skillId as never } : {}),
      },
    }),
  );
  const rows: ReadonlyArray<PersonCard> = people.data ?? [];

  return (
    <Page>
      <div className="grid gap-6">
        <PageHeader
          title="Directory"
          description="Find colleagues, coaches, and people who hold a skill badge you are building."
        />
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative block w-full max-w-sm">
            <SearchIcon
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
            />
            <Input
              aria-label="Search people"
              placeholder="Search by name or title"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9"
            />
          </label>
          <NativeSelect
            aria-label="Holds a badge in"
            className="max-w-xs"
            value={skillId}
            onChange={(e) => setSkillId(e.target.value)}
          >
            <option value="">Any skill badge</option>
            {(skills.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                Holds a badge in {s.name}
              </option>
            ))}
          </NativeSelect>
        </div>

        {rows.length > 0 ? (
          <Card>
            <ul className="divide-y divide-line" aria-busy={people.isFetching}>
              {rows.map((p) => (
                <li key={p.person.id}>
                  <Link
                    to="/people/$id"
                    params={{ id: p.person.id }}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-[background-color] duration-150 hover:bg-sunken/70 md:px-5"
                  >
                    <PersonChip person={p.person} size="md" className="min-w-56 flex-1" />
                    <span className="hidden w-52 truncate text-body text-ink-2 md:block">
                      {[p.businessFunction, p.location].filter(Boolean).join(' · ')}
                    </span>
                    <span className="flex items-center gap-1">
                      {p.badges.slice(0, 6).map((b) => (
                        <BadgeSeal
                          key={`${b.skill.id}-${b.level}`}
                          level={b.level as 2 | 3 | 4}
                          domain={b.skill.domain}
                          size={24}
                          label={`${b.skill.name} · ${levelName(b.level)}`}
                        />
                      ))}
                    </span>
                    {p.relation && p.relation !== 'You' ? (
                      <span className="text-sm font-medium text-primary-ink">{p.relation}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <EmptyState>
            {people.isFetching ? 'Searching...' : 'No one matches. Try a different name or skill.'}
          </EmptyState>
        )}
      </div>
    </Page>
  );
};

/** Privacy checks panel (ADR 0015), embedded in Program hub tabs. */
export const AiUsagePanel = ({ usage }: { readonly usage: AiUsageView }) => (
  <div className="grid gap-5">
    <p className="max-w-2xl text-body text-ink-2 tabular">
      {usage.totalChecks} automated privacy checks, {usage.totalHolds} held or escalated, from{' '}
      {formatDate(usage.from)} to {formatDate(usage.to, { year: 'numeric' })}. Automated checks may
      hold text for a person to review; they never clear anything automatically.
    </p>
    {usage.rows.length === 0 ? (
      <EmptyState>No automated privacy checks ran in this period.</EmptyState>
    ) : (
      <>
        <Card className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-sunken/70 text-sm text-ink-3">
                {['Day', 'Question set', 'Provider', 'Checks', 'Failed', 'Held or escalated'].map(
                  (h) => (
                    <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular">
              {usage.rows.map((r) => (
                <tr key={`${r.day}-${r.questionSet}-${r.provider}`}>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2">{formatDate(r.day)}</td>
                  <td className="px-4 py-3 font-medium whitespace-nowrap text-ink">
                    {r.questionSet}
                  </td>
                  <td className="px-4 py-3 text-ink-2">{r.provider}</td>
                  <td className="px-4 py-3 text-ink">{r.checks}</td>
                  <td className="px-4 py-3 text-ink">{r.failed}</td>
                  <td className="px-4 py-3 text-ink">{r.holds}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card className="md:hidden">
          <ul className="divide-y divide-line">
            {usage.rows.map((r) => (
              <li key={`${r.day}-${r.questionSet}-${r.provider}`} className="grid gap-3 px-4 py-4">
                <p className="flex flex-wrap items-baseline gap-x-2 text-body">
                  <span className="font-medium text-ink">{r.questionSet}</span>
                  <span className="text-sm text-ink-3">
                    {formatDate(r.day)} · {r.provider}
                  </span>
                </p>
                <dl className="grid grid-cols-3 gap-3 text-body tabular">
                  {(
                    [
                      ['Checks', r.checks],
                      ['Failed', r.failed],
                      ['Held', r.holds],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="grid">
                      <dt className="text-sm text-ink-3">{label}</dt>
                      <dd className="font-medium text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </Card>
      </>
    )}
  </div>
);

/** Audit trail panel, embedded in Program hub tabs. */
export const AuditPanel = ({ events }: { readonly events: ReadonlyArray<AuditEventView> }) => {
  const [filter, setFilter] = useState('');
  const visible = events.filter((e) =>
    `${e.entityType} ${e.event} ${e.actor?.displayName ?? 'system'} ${e.reason ?? ''}`
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-body text-ink-2">
          Immutable log of who did what, when, why, and under which policy. Reading this log is
          itself recorded.
        </p>
        <Input
          aria-label="Filter audit events"
          placeholder="Filter by entity, event, or person"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full sm:w-72"
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState>No audit events match that filter.</EmptyState>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-sunken/70 text-sm text-ink-3">
                {['When', 'Who', 'What', 'Change', 'Why', 'Policy'].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line align-top tabular">
              {visible.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2">
                    {new Date(e.at).toLocaleString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-3">
                    {e.actor ? (
                      <PersonChip person={e.actor} size="xs" />
                    ) : (
                      <span className="text-ink-3">System</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-ink">{e.event}</span>
                    <span className="block text-ink-3">
                      {e.entityType} · {e.entityId}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-2">
                    {e.fromState || e.toState
                      ? `${e.fromState ?? 'none'} -> ${e.toState ?? 'none'}`
                      : 'None'}
                  </td>
                  <td className="max-w-72 px-4 py-3 text-ink-2">{e.reason ?? 'None'}</td>
                  <td className="px-4 py-3 text-ink-3">{e.policyVersion ?? 'None'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
};
