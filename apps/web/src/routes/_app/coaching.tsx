import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Schema } from 'effect';
import { CoachingScreen, type CoachingTab } from '@/features/support/support-screens.tsx';
import { queryOptions } from '@/lib/api.ts';

const teamQuery = queryOptions('support', 'team', undefined);
const coachingQuery = queryOptions('support', 'coaching', undefined);

const Coaching = () => {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CoachingScreen
      team={useSuspenseQuery(teamQuery).data}
      coaching={useSuspenseQuery(coachingQuery).data}
      tab={tab ?? 'all'}
      onTab={(next: CoachingTab) => void navigate({ search: { tab: next } })}
    />
  );
};

export const Route = createFileRoute('/_app/coaching')({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({
      tab: Schema.optional(Schema.Literals(['all', 'reports', 'coachees'])),
    }),
  ),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(teamQuery),
      context.queryClient.ensureQueryData(coachingQuery),
    ]);
  },
  component: Coaching,
});
