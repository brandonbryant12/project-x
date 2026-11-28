import { createFileRoute, redirect } from '@tanstack/react-router';
import { Schema } from 'effect';

export const Route = createFileRoute('/_app/inbox')({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({
      tab: Schema.optional(Schema.Literals(['requests', 'drafts', 'signed', 'mine'])),
    }),
  ),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/feedback',
      search: search.tab ? { tab: search.tab } : {},
      replace: true,
    });
  },
});
