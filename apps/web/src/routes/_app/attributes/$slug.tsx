import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { AttributeScreen } from '@/features/catalog/catalog-screens.tsx';
import { queryOptions } from '@/lib/api.ts';

const query = (slug: string) => queryOptions('catalog', 'attribute', { params: { slug } });

const Attribute = () => {
  const { slug } = Route.useParams();
  return <AttributeScreen attribute={useSuspenseQuery(query(slug)).data} />;
};

export const Route = createFileRoute('/_app/attributes/$slug')({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(query(params.slug)),
  component: Attribute,
});
