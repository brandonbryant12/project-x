import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/admin/policy')({
  beforeLoad: () => {
    throw redirect({ to: '/program', search: { tab: 'policy' }, replace: true });
  },
});
