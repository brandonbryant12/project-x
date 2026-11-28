import type { SessionView } from '@repo/api';
import { BrandLockup, cn, PersonAvatar } from '@repo/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { queryOptions } from '@/lib/api.ts';
import { navFor, type NavItem } from './nav.ts';

export const useInboxCount = (enabled: boolean) => {
  const { data } = useQuery({ ...queryOptions('observations', 'inbox', undefined), enabled });
  return data ? data.requests.length + data.drafts.length : 0;
};

const NavLink = ({ item, count }: { readonly item: NavItem; readonly count: number }) => (
  <Link
    to={item.to as '/'}
    activeOptions={{ exact: item.to === '/' }}
    className="group relative flex h-10 items-center gap-3 rounded-control px-3 text-body font-medium text-ink-2 transition-[background-color,color] duration-160 ease-standard hover:bg-sunken hover:text-ink data-[status=active]:bg-primary-soft data-[status=active]:text-primary-ink"
  >
    <item.icon
      aria-hidden
      className="size-4.5 shrink-0 text-ink-3 transition-colors duration-160 group-hover:text-ink-2 group-data-[status=active]:text-primary"
    />
    <span className="flex-1 truncate">{item.label}</span>
    {item.badge === 'inbox' && count > 0 ? (
      <span
        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-fg tabular"
        aria-label={`${count} waiting on you`}
      >
        {count}
      </span>
    ) : null}
  </Link>
);

export const Sidebar = ({ session }: { readonly session: SessionView }) => {
  const count = useInboxCount(session.relations.canObserve);
  const groups = navFor(session);
  return (
    <aside className="sticky top-0 hidden h-dvh w-[244px] shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <Link to="/" className="group/brand flex h-14 items-center border-b border-line px-5">
        <BrandLockup size="sm" />
      </Link>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map((group, idx) => (
          <div
            key={group.label ?? 'core'}
            className={cn('grid gap-1', idx > 0 && 'mt-6 border-t border-line pt-5')}
          >
            {group.label ? (
              <p className="px-3 pb-1 text-sm font-medium text-ink-3">{group.label}</p>
            ) : null}
            {group.items.map((item) => (
              <NavLink key={item.key} item={item} count={count} />
            ))}
          </div>
        ))}
      </nav>
      <Link
        to="/people/$id"
        params={{ id: session.person.id }}
        className="m-3 flex items-center gap-3 rounded-card border border-transparent p-2.5 transition-[background-color,border-color] duration-160 ease-standard hover:border-line hover:bg-sunken"
      >
        <PersonAvatar person={session.person} size="sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-ink">
            {session.person.displayName}
          </span>
          <span className="block truncate text-sm text-ink-3">{session.tenant.name}</span>
        </span>
      </Link>
    </aside>
  );
};
