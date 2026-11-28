import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/team/$personId')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/people/$id', params: { id: params.personId }, replace: true });
  },
});
