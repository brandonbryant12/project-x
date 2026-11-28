import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { PlansHubScreen } from '@/features/plans/plans-hub-screen.tsx';
import { queryOptions } from '@/lib/api.ts';

const mineQuery = queryOptions('development', 'mine', undefined);

const PlansHubRoute = () => <PlansHubScreen development={useSuspenseQuery(mineQuery).data} />;

export const Route = createFileRoute('/_app/plans/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(mineQuery),
  component: PlansHubRoute,
});
