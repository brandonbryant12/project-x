import type { ObservationView } from '@repo/api';
import { Button, Card, DueLabel, SectionLabel, StatusPill, toast } from '@repo/ui';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon } from 'lucide-react';
import { useState } from 'react';
import { Page } from '@/components/page.tsx';
import { useApiMutation } from '@/lib/api.ts';
import { formatLongDate } from '@/lib/format.ts';
import { OBSERVATION_STATUS } from '@/lib/lifecycle-presentation.ts';
import { NOTE_EVENTS, NoteEventDialog, type NoteEvent } from './event-dialog.tsx';
import { EvidenceCard, PeopleLine, RatingRead } from './parts.tsx';

const SIMPLE_EVENTS = {
  ACKNOWLEDGE: 'Acknowledge',
  RESUBMIT: 'Resend',
  WITHDRAW: 'Withdraw request',
  START: 'Start observing',
} as const;

const statusLine = (view: ObservationView) => {
  const observer = view.observer.displayName.split(' ')[0];
  switch (view.status) {
    case 'requested':
      return `Waiting for ${observer} to observe.`;
    case 'drafting':
      return `${observer} has started.`;
    case 'returned':
      return `${observer} sent this back.`;
    case 'signed':
      return view.signedAt
        ? `Signed by ${view.observer.displayName} on ${formatLongDate(view.signedAt)}.`
        : 'Signed.';
    case 'declined':
      return `${observer} declined this request.`;
    case 'withdrawn':
      return 'This request was withdrawn.';
    case 'expired':
      return 'This request closed without a signature. The work is still in your plan. You can ask again, or ask someone else.';
    case 'voided':
      return 'This observation was voided and its credit reversed.';
  }
};

/** Everyone who is not actively drafting it: the subject, leaders, and the observer after signing. */
export const ReadView = ({ view }: { readonly view: ObservationView }) => {
  const [noteEvent, setNoteEvent] = useState<NoteEvent | null>(null);
  const transition = useApiMutation('observations', 'transition', {
    onSuccess: () => {
      setNoteEvent(null);
      toast.success('Updated.');
    },
  });
  const simple = view.actions.filter((a): a is keyof typeof SIMPLE_EVENTS => a in SIMPLE_EVENTS);
  const withNote = view.actions.filter((a): a is NoteEvent => a in NOTE_EVENTS);
  const signed = view.status === 'signed' || view.status === 'voided';
  const first = view.subject.displayName.split(' ')[0] ?? '';

  return (
    <Page width="reading">
      <div className="grid gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/feedback"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 transition-[color] duration-150 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Feedback
          </Link>
          <StatusPill {...OBSERVATION_STATUS[view.status]} />
          {view.status === 'requested' ||
          view.status === 'drafting' ||
          view.status === 'returned' ? (
            <DueLabel dueAt={view.dueAt} />
          ) : null}
        </div>

        <header className="grid gap-2">
          <h1 className="font-display text-display font-bold text-ink">
            {view.interaction.activityTitle}
          </h1>
          <p className="text-body text-ink-2">{statusLine(view)}</p>
          <div className="pt-2">
            <PeopleLine view={view} />
          </div>
        </header>

        {view.returnNote && view.status === 'returned' ? (
          <Card className="grid gap-1.5 border-l-[3px] border-l-warning bg-warning-soft/45 px-5 py-4">
            <p className="text-sm font-medium text-warning-ink">
              {view.observer.displayName.split(' ')[0]} sent this back with a note
            </p>
            <p className="max-w-prose text-body text-ink">"{view.returnNote}"</p>
          </Card>
        ) : null}

        {view.declineReason && view.status === 'declined' ? (
          <p className="text-body text-ink-2">Reason: {view.declineReason}</p>
        ) : null}

        {signed ? (
          <section className="grid gap-4">
            <SectionLabel>What {view.observer.displayName.split(' ')[0]} observed</SectionLabel>
            <Card className="grid gap-5 p-5 md:p-6">
              <div className="divide-y divide-line">
                {view.ratings.map((r) => (
                  <RatingRead key={r.skill.id} rating={r} />
                ))}
              </div>
              {view.narrativeVisible ? (
                <figure className="grid gap-3 border-t border-line pt-5">
                  <blockquote className="max-w-prose border-l-2 border-primary pl-4 text-body text-ink">
                    {view.narrativeSaw}
                  </blockquote>
                  {view.narrativeNext ? (
                    <p className="max-w-prose text-body text-ink-2">
                      <span className="font-semibold text-ink">Try next time: </span>
                      {view.narrativeNext}
                    </p>
                  ) : null}
                  <figcaption className="text-sm text-ink-3">
                    Observed by {view.observer.displayName}
                  </figcaption>
                </figure>
              ) : (
                <p className="border-t border-line pt-4 text-body text-ink-3">
                  Narratives are visible to {first}, their coaches, and their direct leader.
                </p>
              )}
              {view.acknowledgedAt ? (
                <p className="text-sm text-ink-3 tabular">
                  {first} acknowledged this on {formatLongDate(view.acknowledgedAt)}.
                </p>
              ) : null}
            </Card>
          </section>
        ) : null}

        <Card className="p-5 md:p-6">
          <EvidenceCard view={view} showTitle={false} />
        </Card>

        {simple.length + withNote.length > 0 ? (
          <div className="flex flex-wrap gap-2 border-t border-line pt-5">
            {simple.map((a) => (
              <Button
                key={a}
                variant={a === 'ACKNOWLEDGE' || a === 'RESUBMIT' ? 'primary' : 'secondary'}
                disabled={transition.isPending}
                onClick={() =>
                  transition.mutate({ params: { id: view.id }, payload: { event: a, note: null } })
                }
              >
                {SIMPLE_EVENTS[a]}
              </Button>
            ))}
            {withNote.map((a) => (
              <Button key={a} variant="ghost" onClick={() => setNoteEvent(a)}>
                {NOTE_EVENTS[a].label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      <NoteEventDialog
        event={noteEvent}
        pending={transition.isPending}
        onClose={() => setNoteEvent(null)}
        onSubmit={(event, note) =>
          transition.mutate({ params: { id: view.id }, payload: { event, note: note || null } })
        }
      />
    </Page>
  );
};
