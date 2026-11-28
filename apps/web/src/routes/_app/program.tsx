import { createFileRoute } from '@tanstack/react-router';
import { Schema } from 'effect';
import { ProgramScreen, type ProgramTab } from '@/features/admin/program-screen.tsx';

const Program = () => {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ProgramScreen
      tab={tab}
      onTab={(next: ProgramTab) => void navigate({ search: { tab: next } })}
    />
  );
};

export const Route = createFileRoute('/_app/program')({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({
      tab: Schema.optional(Schema.Literals(['adoption', 'policy', 'ai-usage', 'audit'])),
    }),
  ),
  component: Program,
});
