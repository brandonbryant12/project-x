import { createFileRoute, redirect } from '@tanstack/react-router';
import { Schema } from 'effect';

export const Route = createFileRoute('/_app/development')({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({ start: Schema.optional(Schema.Literals(['plan'])) }),
  ),
  beforeLoad: ({ search }) => {
    throw redirect({ to: (search.start === 'plan' ? '/plans/new' : '/plans') as '/' });
  },
  component: () => null,
});
