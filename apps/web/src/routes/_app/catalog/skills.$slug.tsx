import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/catalog/skills/$slug')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/skills/$slug', params: { slug: params.slug }, replace: true });
  },
});
