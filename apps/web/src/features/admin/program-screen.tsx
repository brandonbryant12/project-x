import { EmptyState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Page, PageHeader } from '@/components/page.tsx';
import { QueryBoundary } from '@/components/query-boundary.tsx';
import { AdoptionPanel } from '@/features/hub/adoption-screen.tsx';
import { AiUsagePanel, AuditPanel } from '@/features/people/people-screens.tsx';
import { queryOptions } from '@/lib/api.ts';
import { useSession } from '@/lib/session.ts';
import { PolicyPanel } from './policy-screen.tsx';

export type ProgramTab = 'adoption' | 'policy' | 'ai-usage' | 'audit';

const TabSkeleton = () => (
  <div className="grid gap-4" aria-busy="true">
    <Skeleton className="h-6 w-80 max-w-full" />
    <Skeleton className="h-44 w-full" />
  </div>
);

const AdoptionTabContent = () => {
  const { data } = useSuspenseQuery(queryOptions('hub', 'adoption', undefined));
  return <AdoptionPanel data={data} />;
};

const PolicyTabContent = () => {
  const { data } = useSuspenseQuery(queryOptions('admin', 'policy', undefined));
  return <PolicyPanel policy={data} />;
};

const AiUsageTabContent = () => {
  const { data } = useSuspenseQuery(queryOptions('admin', 'aiUsage', { query: {} }));
  return <AiUsagePanel usage={data} />;
};

const AuditTabContent = () => {
  const { data } = useSuspenseQuery(queryOptions('admin', 'auditTrail', { query: { limit: 200 } }));
  return <AuditPanel events={data} />;
};

export const ProgramScreen = ({
  tab,
  onTab,
}: {
  readonly tab?: ProgramTab | undefined;
  readonly onTab: (next: ProgramTab) => void;
}) => {
  const session = useSession();
  const isAdmin = session.grants.includes('tenant_admin');
  const isProgramOwner = session.grants.includes('program_owner');

  const allowedTabs: Array<{ readonly key: ProgramTab; readonly label: string }> = [];
  if (isAdmin || isProgramOwner) {
    allowedTabs.push({ key: 'adoption', label: 'Adoption' });
  }
  if (isAdmin || isProgramOwner) {
    allowedTabs.push({ key: 'policy', label: 'Policy' });
  }
  if (isAdmin) {
    allowedTabs.push({ key: 'ai-usage', label: 'Privacy checks' });
    allowedTabs.push({ key: 'audit', label: 'Audit trail' });
  }

  const firstTab = allowedTabs[0];
  if (!firstTab) {
    return (
      <Page>
        <PageHeader title="Program" />
        <EmptyState title="Program governance access required">
          Program adoption, policy, privacy checks, and audit trail are available to program owners
          and tenant admins.
        </EmptyState>
      </Page>
    );
  }

  const activeTab: ProgramTab = tab && allowedTabs.some((t) => t.key === tab) ? tab : firstTab.key;

  return (
    <Page>
      <div className="grid gap-6">
        <PageHeader
          title="Program"
          description="Monitor aggregate adoption, configure firm badge criteria, review automated privacy checks, and inspect the audit trail."
        />

        <Tabs value={activeTab} onValueChange={(v) => onTab(v as ProgramTab)}>
          <TabsList className="w-full flex-wrap">
            {allowedTabs.map((t) => (
              <TabsTrigger key={t.key} value={t.key}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {activeTab === 'adoption' ? (
            <TabsContent value="adoption">
              <QueryBoundary fallback={<TabSkeleton />}>
                <AdoptionTabContent />
              </QueryBoundary>
            </TabsContent>
          ) : null}

          {activeTab === 'policy' ? (
            <TabsContent value="policy">
              <QueryBoundary fallback={<TabSkeleton />}>
                <PolicyTabContent />
              </QueryBoundary>
            </TabsContent>
          ) : null}

          {activeTab === 'ai-usage' ? (
            <TabsContent value="ai-usage">
              <QueryBoundary fallback={<TabSkeleton />}>
                <AiUsageTabContent />
              </QueryBoundary>
            </TabsContent>
          ) : null}

          {activeTab === 'audit' ? (
            <TabsContent value="audit">
              <QueryBoundary fallback={<TabSkeleton />}>
                <AuditTabContent />
              </QueryBoundary>
            </TabsContent>
          ) : null}
        </Tabs>
      </div>
    </Page>
  );
};
