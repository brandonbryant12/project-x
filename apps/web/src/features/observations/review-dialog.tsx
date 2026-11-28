import type { ObservationView } from '@repo/api';
import {
  BadgeSeal,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Kbd,
} from '@repo/ui';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { describeError } from '@/lib/api.ts';
import { formatDate, levelName } from '@/lib/format.ts';
import type { Draft } from './use-observation-draft.ts';

/**
 * Review reads like a statement; signing is permanent and never optimistic.
 * On success the dialog transitions into the signed receipt.
 */
export const ReviewAndSignDialog = ({
  open,
  onOpenChange,
  subjectName,
  occurredOn,
  draft,
  skillName,
  onSign,
  afterSigning = '/feedback',
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly subjectName: string;
  readonly occurredOn: string;
  readonly draft: Draft;
  readonly skillName: (id: string) => string;
  readonly onSign: () => Promise<ObservationView>;
  readonly afterSigning?: '/feedback' | '/';
}) => {
  const [phase, setPhase] = useState<'review' | 'posting' | 'done'>('review');
  const [error, setError] = useState<string | null>(null);
  const [signed, setSigned] = useState<ObservationView | null>(null);
  const navigate = useNavigate();
  const first = subjectName.split(' ')[0] ?? subjectName;

  const sign = async () => {
    setPhase('posting');
    setError(null);
    try {
      setSigned(await onSign());
      setPhase('done');
    } catch (e) {
      setError(`Not signed. Nothing was posted. ${describeError(e)}`);
      setPhase('review');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (phase === 'posting') return;
        onOpenChange(o);
        if (!o && phase === 'done') void navigate({ to: afterSigning });
      }}
    >
      <DialogContent className="max-w-[480px]">
        {phase !== 'done' ? (
          <div key="review" className="grid animate-fade-up gap-5">
            <div className="grid gap-1.5 pr-6">
              <DialogTitle className="font-display text-heading font-semibold">
                Publish feedback for {subjectName}
              </DialogTitle>
              <DialogDescription>
                From {formatDate(occurredOn)} · {first} will see your note right away and it counts
                toward their skill progress.
              </DialogDescription>
            </div>
            <ul className="grid gap-2 border-y border-line py-4">
              {draft.ratings.map((r) => (
                <li key={r.skillId} className="flex items-baseline justify-between gap-4 text-body">
                  <span className="font-medium text-ink">{skillName(r.skillId)}</span>
                  <span className="text-sm text-ink-2">
                    {r.level ? levelName(r.level) : 'No level'}
                    {r.credit ? '' : ' · Feedback only'}
                    {r.indicatorIds.length > 0 ? ` · ${r.indicatorIds.length} seen` : ''}
                  </span>
                </li>
              ))}
            </ul>
            <blockquote className="max-h-48 overflow-y-auto border-l-2 border-primary pl-4 text-body text-ink">
              {draft.narrativeSaw}
            </blockquote>
            {error ? (
              <p role="alert" className="text-body text-danger-ink">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                autoFocus
                onClick={() => onOpenChange(false)}
                disabled={phase === 'posting'}
              >
                Go back
              </Button>
              <Button variant="primary" onClick={() => void sign()} disabled={phase === 'posting'}>
                {phase === 'posting' ? 'Posting to the record...' : 'Publish feedback'}
              </Button>
            </div>
          </div>
        ) : null}
        {phase === 'done' && signed ? (
          <Receipt
            view={signed}
            nextLabel={afterSigning === '/feedback' ? 'Next in feedback' : null}
            onNext={() => void navigate({ to: afterSigning })}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
};

const Receipt = ({
  view,
  nextLabel,
  onNext,
  onDone,
}: {
  readonly view: ObservationView;
  readonly nextLabel: string | null;
  readonly onNext: () => void;
  readonly onDone: () => void;
}) => {
  const first = view.subject.displayName.split(' ')[0] ?? '';
  const badge = view.badgesEarned.at(-1);
  return (
    <div key="receipt" className="grid animate-fade-up gap-5">
      <div className="flex items-center gap-4">
        {badge ? (
          <BadgeSeal level={badge.level as 2 | 3} domain={badge.skill.domain} size={64} settle />
        ) : null}
        <div className="grid gap-1">
          <DialogTitle className="font-display text-heading font-semibold">Signed</DialogTitle>
          <DialogDescription>{first} can read your note today.</DialogDescription>
        </div>
      </div>
      {view.credits.length > 0 ? (
        <ul className="grid gap-1.5 border-y border-line py-4">
          {view.credits.map((c) => (
            <li key={c.skill.id} className="flex items-baseline justify-between gap-4 text-body">
              <span className="text-ink">{c.skill.name}</span>
              <span className="text-sm text-ink-2">
                {c.levelName}
                {c.firstHand ? ' · First-hand' : ' · From debrief'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-ink-2">Feedback only. Nothing was credited this time.</p>
      )}
      {badge ? (
        <p className="rounded-control bg-medal-soft px-3.5 py-2.5 text-body font-medium text-medal-ink">
          This completed {first}'s {badge.skill.name} ({badge.levelName}) badge.
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        {nextLabel ? (
          <>
            <Button variant="ghost" onClick={onDone}>
              Done
            </Button>
            <Button variant="primary" onClick={onNext}>
              {nextLabel}{' '}
              <Kbd className="ml-1 border-primary-fg/30 bg-transparent text-primary-fg">J</Kbd>
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onDone}>
            Done
          </Button>
        )}
      </div>
    </div>
  );
};
