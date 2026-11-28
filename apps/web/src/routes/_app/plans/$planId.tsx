import type { PlanId } from '@repo/domain';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { PlanDetailScreen } from '@/features/plans/plan-detail-screen.tsx';
import { queryOptions } from '@/lib/api.ts';

const planQuery = (planId: string) =>
  queryOptions('development', 'getPlan', { params: { id: planId as PlanId } });

const PlanDetailRoute = () => {
  const { planId } = Route.useParams();
  const { data } = useSuspenseQuery(planQuery(planId));
  return <PlanDetailScreen plan={data} />;
};

export const Route = createFileRoute('/_app/plans/$planId')({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(planQuery(params.planId)),
  component: PlanDetailRoute,
});
