import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/admin/ai-usage')({
  beforeLoad: () => {
    throw redirect({ to: '/program', search: { tab: 'ai-usage' }, replace: true });
  },
});
