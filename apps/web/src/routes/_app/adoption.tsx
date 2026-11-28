import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/adoption')({
  beforeLoad: () => {
    throw redirect({ to: '/program', search: { tab: 'adoption' }, replace: true });
  },
});
