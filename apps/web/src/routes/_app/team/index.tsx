import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/team/')({
  beforeLoad: () => {
    throw redirect({ to: '/coaching', search: { tab: 'reports' }, replace: true });
  },
});
