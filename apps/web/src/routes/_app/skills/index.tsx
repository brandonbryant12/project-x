import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Schema } from 'effect';
import { SkillsScreen, type SkillsViewTab } from '@/features/catalog/catalog-screens.tsx';
import { queryOptions } from '@/lib/api.ts';

const skills = queryOptions('catalog', 'skills', { query: {} });
const attributes = queryOptions('catalog', 'attributes', { query: {} });
const insights = queryOptions('catalog', 'insights', undefined);

const Skills = () => {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SkillsScreen
      skills={useSuspenseQuery(skills).data}
      attributes={useSuspenseQuery(attributes).data}
      insights={useSuspenseQuery(insights).data}
      tab={tab ?? 'attributes'}
      onTab={(next: SkillsViewTab) => void navigate({ search: { tab: next } })}
    />
  );
};

export const Route = createFileRoute('/_app/skills/')({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({
      tab: Schema.optional(Schema.Literals(['attributes', 'skills', 'badges'])),
    }),
  ),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(skills),
      context.queryClient.ensureQueryData(attributes),
      context.queryClient.ensureQueryData(insights),
    ]);
  },
  component: Skills,
});
