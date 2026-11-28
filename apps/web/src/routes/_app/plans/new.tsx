import { PlanTier } from '@repo/domain';
import { createFileRoute } from '@tanstack/react-router';
import { Schema } from 'effect';
import { PlanBuilderScreen } from '@/features/plans/plan-builder-screen.tsx';

const PlanBuilderRoute = () => {
  const search = Route.useSearch();
  return (
    <PlanBuilderScreen
      initialTier={search.tier}
      initialSkillId={search.skillId}
      initialAttributeId={search.attributeId}
    />
  );
};

export const Route = createFileRoute('/_app/plans/new')({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({
      tier: Schema.optional(PlanTier),
      skillId: Schema.optional(Schema.String),
      attributeId: Schema.optional(Schema.String),
    }),
  ),
  component: PlanBuilderRoute,
});
