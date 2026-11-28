import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/catalog/skills/')({
  beforeLoad: () => {
    throw redirect({ to: '/skills', replace: true });
  },
});
