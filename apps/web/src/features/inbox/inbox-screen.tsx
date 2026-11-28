import type { InboxItem, InboxView } from '@repo/api';
import {
  Button,
  Card,
  DueLabel,
  EmptyState,
  PersonAvatar,
  SegmentedControl,
  SegmentedItem,
  StatusPill,
} from '@repo/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { MessageSquarePlusIcon, SendIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Page, PageHeader } from '@/components/page.tsx';
import { useLogDialog } from '@/components/shell/log-dialog-context.tsx';
import { formatDate } from '@/lib/format.ts';
import { OBSERVATION_STATUS } from '@/lib/lifecycle-presentation.ts';
import { useSession } from '@/lib/session.ts';

export type InboxTab = 'requests' | 'drafts' | 'signed' | 'mine';

const WEEK = 7 * 86_400_000;

const rowActionLabel = (item: InboxItem, perspective: 'observer' | 'subject') => {
  if (perspective === 'subject') return 'View';
  if (item.status === 'requested') return 'Give feedback';
  if (item.status === 'drafting') return 'Continue';
  return 'View';
};

const Row = ({
  item,
  perspective,
}: {
  readonly item: InboxItem;
  readonly perspective: 'observer' | 'subject';
}) => {
  const navigate = useNavigate();
  const person = perspective === 'observer' ? item.subject : item.observer;
  const open = () => void navigate({ to: '/observations/$id', params: { id: item.id } });
  const isActionable =
    perspective === 'observer' && (item.status === 'requested' || item.status === 'drafting');

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        data-inbox-row
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open();
          }
        }}
        className="flex w-full cursor-pointer flex-wrap items-center gap-3.5 px-4 py-4 text-left transition-[background-color] duration-150 hover:bg-sunken/70 focus-visible:bg-sunken focus-visible:outline-none md:px-5"
      >
        <PersonAvatar person={person} size="md" />
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-body font-semibold text-ink">
              {perspective === 'subject' ? `Asked ${person.displayName}` : person.displayName}
            </span>
            {item.status === 'signed' ? (
              <span className="text-sm text-ink-3 tabular">
                Published {formatDate(item.updatedAt)}
              </span>
            ) : (
              <DueLabel dueAt={item.dueAt} />
            )}
          </span>
          <span className="truncate text-body text-ink-2">
            {item.activityTitle} · {formatDate(item.occurredOn)}
          </span>
          {item.evidencePreview ? (
            <span className="line-clamp-1 text-sm text-ink-3">"{item.evidencePreview}"</span>
          ) : null}
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-3">
            {item.skills.length > 0 ? (
              <span>{item.skills.map((s) => s.name).join(' · ')}</span>
            ) : null}
            {perspective === 'subject' ||
            item.status === 'drafting' ||
            item.status === 'returned' ? (
              <StatusPill {...OBSERVATION_STATUS[item.status]} />
            ) : null}
          </span>
        </span>
        <Button
          size="sm"
          variant={isActionable ? 'primary' : 'secondary'}
          asChild
          onClick={(e) => e.stopPropagation()}
        >
          <Link to="/observations/$id" params={{ id: item.id }}>
            {rowActionLabel(item, perspective)}
          </Link>
        </Button>
      </div>
    </li>
  );
};

const Group = ({
  label,
  items,
  perspective,
}: {
  readonly label?: string | undefined;
  readonly items: ReadonlyArray<InboxItem>;
  readonly perspective: 'observer' | 'subject';
}) =>
  items.length === 0 ? null : (
    <section className="grid gap-2.5">
      {label ? <h2 className="font-display text-heading font-semibold text-ink">{label}</h2> : null}
      <Card>
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <Row key={item.id} item={item} perspective={perspective} />
          ))}
        </ul>
      </Card>
    </section>
  );

const ByUrgency = ({ items }: { readonly items: ReadonlyArray<InboxItem> }) => {
  const [now] = useState(() => Date.now());
  const soon = items.filter((i) => new Date(i.dueAt).getTime() - now < WEEK);
  const later = items.filter((i) => !soon.includes(i));
  return (
    <div className="grid gap-6">
      <Group
        label={soon.length > 0 && later.length > 0 ? 'Closing this week' : undefined}
        items={soon}
        perspective="observer"
      />
      <Group label={soon.length > 0 ? 'Later' : undefined} items={later} perspective="observer" />
    </div>
  );
};

/** J/K to move between rows, Enter to open; inactive while typing. */
const useRowKeys = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, [contenteditable]') || e.metaKey || e.ctrlKey) return;
      if (e.key !== 'j' && e.key !== 'k') return;
      const rows = [...(ref.current?.querySelectorAll<HTMLElement>('[data-inbox-row]') ?? [])];
      if (rows.length === 0) return;
      const index = rows.indexOf(document.activeElement as HTMLElement);
      const next = e.key === 'j' ? Math.min(rows.length - 1, index + 1) : Math.max(0, index - 1);
      rows[index === -1 ? 0 : next]?.focus();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return ref;
};

const InboxTabPanel = ({
  tab,
  inbox,
  canObserve,
  onAskForFeedback,
}: {
  readonly tab: InboxTab;
  readonly inbox: InboxView;
  readonly canObserve: boolean;
  readonly onAskForFeedback: () => void;
}) => {
  if (tab === 'requests') {
    if (inbox.requests.length > 0) return <ByUrgency items={inbox.requests} />;
    return (
      <EmptyState
        title="You are all caught up"
        action={
          canObserve ? (
            <Button variant="primary" size="sm" asChild>
              <Link to="/observations/new">
                <MessageSquarePlusIcon /> Give feedback
              </Link>
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={onAskForFeedback}>
              <SendIcon /> Ask for feedback
            </Button>
          )
        }
      >
        No feedback requests are waiting on you right now. If you watched someone handle a great
        client conversation, you can share feedback directly.
      </EmptyState>
    );
  }
  if (tab === 'drafts') {
    if (inbox.drafts.length > 0) return <Group items={inbox.drafts} perspective="observer" />;
    return (
      <EmptyState>
        No saved drafts. Feedback you save for later appears here until you publish it.
      </EmptyState>
    );
  }
  if (tab === 'mine') {
    if (inbox.mine.length > 0) return <Group items={inbox.mine} perspective="subject" />;
    return (
      <EmptyState
        action={
          <Button variant="secondary" size="sm" onClick={onAskForFeedback}>
            <SendIcon /> Ask for feedback
          </Button>
        }
      >
        No open requests sent by you. After real client work, ask a coach or leader to observe and
        share feedback.
      </EmptyState>
    );
  }
  if (inbox.signed.length > 0) return <Group items={inbox.signed} perspective="observer" />;
  return <EmptyState>Published observations appear here once signed.</EmptyState>;
};

export const InboxScreen = ({
  inbox,
  tab,
  onTab,
}: {
  readonly inbox: InboxView;
  readonly tab: InboxTab;
  readonly onTab: (tab: InboxTab) => void;
}) => {
  const session = useSession();
  const log = useLogDialog();
  const ref = useRowKeys();
  const counts = {
    requests: inbox.requests.length,
    drafts: inbox.drafts.length,
    signed: inbox.signed.length,
    mine: inbox.mine.length,
  };

  return (
    <Page width="reading">
      <div className="grid gap-6">
        <PageHeader
          title="Feedback"
          description="Respond to advisors asking for feedback, finish saved drafts, or follow up on requests you sent."
          actions={
            session.relations.canObserve ? (
              <Button variant="primary" asChild>
                <Link to="/observations/new">
                  <MessageSquarePlusIcon /> Give feedback
                </Link>
              </Button>
            ) : (
              <Button variant="primary" onClick={() => log.show()}>
                <SendIcon /> Ask for feedback
              </Button>
            )
          }
        />

        <div ref={ref} className="grid gap-6">
          <SegmentedControl
            type="single"
            value={tab}
            onValueChange={(v) => v && onTab(v as InboxTab)}
            aria-label="Feedback filter"
            className="flex-wrap justify-self-start"
          >
            <SegmentedItem value="requests">
              Waiting on you{counts.requests ? ` (${counts.requests})` : ''}
            </SegmentedItem>
            <SegmentedItem value="drafts">
              Drafts{counts.drafts ? ` (${counts.drafts})` : ''}
            </SegmentedItem>
            <SegmentedItem value="mine">
              Sent by you{counts.mine ? ` (${counts.mine})` : ''}
            </SegmentedItem>
            <SegmentedItem value="signed">
              Published{counts.signed ? ` (${counts.signed})` : ''}
            </SegmentedItem>
          </SegmentedControl>

          <InboxTabPanel
            tab={tab}
            inbox={inbox}
            canObserve={session.relations.canObserve}
            onAskForFeedback={() => log.show()}
          />
        </div>
      </div>
    </Page>
  );
};
