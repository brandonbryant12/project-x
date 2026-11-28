import type { SessionView } from '@repo/api';
import {
  BrandLockup,
  Button,
  Drawer,
  DrawerContent,
  DrawerTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Kbd,
  PersonAvatar,
} from '@repo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  BellIcon,
  CompassIcon,
  HomeIcon,
  InboxIcon,
  LayersIcon,
  LogOutIcon,
  MenuIcon,
  MessageSquarePlusIcon,
  SearchIcon,
  SendIcon,
  UserIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { QuickRequestDialog } from '@/features/feedback-requests/quick-request-dialog.tsx';
import { call } from '@/lib/api.ts';
import { CommandPalette } from './command-palette.tsx';
import { useLogDialog } from './log-dialog-context.tsx';
import { navFor } from './nav.ts';
import { Sidebar, useInboxCount } from './sidebar.tsx';
import { ThemeToggle } from './theme-toggle.tsx';
import { useShortcuts } from './use-shortcuts.ts';

const AccountMenu = ({ session }: { readonly session: SessionView }) => {
  const qc = useQueryClient();
  const signOut = async () => {
    await call('auth', 'signOut', undefined).catch(() => undefined);
    qc.clear();
    window.location.assign('/sign-in');
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          aria-label="Account menu"
        >
          <PersonAvatar person={session.person} size="sm" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>
          <span className="block font-medium text-ink">{session.person.displayName}</span>
          <span className="block text-ink-3">{session.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/people/$id" params={{ id: session.person.id }}>
            <UserIcon /> Your profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/settings">
            <BellIcon /> Notification preferences
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const MobileTabs = ({
  session,
  onMore,
}: {
  readonly session: SessionView;
  readonly onMore: () => void;
}) => {
  const count = useInboxCount(session.relations.canObserve);
  const tab =
    'flex h-[60px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-ink-3 data-[status=active]:text-primary';
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(60px+env(safe-area-inset-bottom))] items-start border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <Link to="/" activeOptions={{ exact: true }} className={tab}>
        <HomeIcon className="size-5" /> Home
      </Link>
      <Link to={'/plans' as '/'} className={tab}>
        <LayersIcon className="size-5" /> Plans
      </Link>
      <Link to={'/skills' as '/'} className={tab}>
        <CompassIcon className="size-5" /> Skills
      </Link>
      <Link to={'/feedback' as '/'} className={tab}>
        <span className="relative">
          <InboxIcon className="size-5" />
          {count > 0 ? (
            <span className="absolute -top-1 -right-2.5 rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-fg tabular">
              {count}
            </span>
          ) : null}
        </span>
        Feedback
      </Link>
      <button type="button" onClick={onMore} className={`${tab} cursor-pointer`}>
        <MenuIcon className="size-5" /> More
      </button>
    </nav>
  );
};

export const AppShell = ({
  session,
  children,
}: {
  readonly session: SessionView;
  readonly children: React.ReactNode;
}) => {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const log = useLogDialog();
  const navigate = useNavigate();
  const canObserve = session.relations.canObserve;
  const handlers = useMemo(
    () => ({
      palette: () => setPaletteOpen(true),
      log: () => log.show(),
      observe: canObserve ? () => void navigate({ to: '/observations/new' }) : null,
    }),
    [log, navigate, canObserve],
  );
  useShortcuts(handlers);

  return (
    <div className="flex min-h-dvh bg-canvas">
      <Sidebar session={session} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur md:px-6">
          <Link to="/" className="group/brand shrink-0 lg:hidden">
            <BrandLockup size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="ml-auto flex h-9 w-9 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-control border border-line bg-canvas px-0 text-sm text-ink-3 transition-[border-color,color,background-color] duration-160 ease-standard hover:border-line-strong hover:bg-surface hover:text-ink-2 sm:w-full sm:max-w-72 sm:justify-start sm:px-3 lg:ml-0"
          >
            <SearchIcon className="size-4 shrink-0" />
            <span className="hidden flex-1 truncate text-left sm:inline">
              Search people, skills, plans...
            </span>
            <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
          </button>

          <div className="ml-auto flex items-center gap-2">
            {canObserve ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void navigate({ to: '/observations/new' })}
                className="hidden sm:inline-flex"
              >
                <MessageSquarePlusIcon /> Give feedback
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => log.show()}
                className="hidden sm:inline-flex"
              >
                <SendIcon /> Ask for feedback
              </Button>
            )}
            <ThemeToggle />
            <AccountMenu session={session} />
          </div>
        </header>
        <main className="flex-1 pb-[calc(76px+env(safe-area-inset-bottom))] lg:pb-0">
          {children}
        </main>
      </div>
      <MobileTabs session={session} onMore={() => setMoreOpen(true)} />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} canObserve={canObserve} />
      <QuickRequestDialog />
      <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} session={session} />
    </div>
  );
};

const MoreSheet = ({
  open,
  onOpenChange,
  session,
}: {
  readonly open: boolean;
  readonly onOpenChange: (o: boolean) => void;
  readonly session: SessionView;
}) => {
  const log = useLogDialog();
  const navigate = useNavigate();
  const canObserve = session.relations.canObserve;
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerTitle className="sr-only">Navigation</DrawerTitle>
        <div className="grid gap-4 overflow-y-auto px-4 py-3">
          <div className="flex gap-2">
            {canObserve ? (
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => {
                  onOpenChange(false);
                  void navigate({ to: '/observations/new' });
                }}
              >
                <MessageSquarePlusIcon /> Give feedback
              </Button>
            ) : null}
            <Button
              variant={canObserve ? 'secondary' : 'primary'}
              className="flex-1"
              onClick={() => {
                onOpenChange(false);
                log.show();
              }}
            >
              <SendIcon /> Ask for feedback
            </Button>
          </div>
          {navFor(session).map((group) => (
            <div key={group.label ?? 'core'} className="grid gap-1">
              {group.label ? (
                <p className="px-2 pb-1 text-sm font-medium text-ink-3">{group.label}</p>
              ) : null}
              {group.items.map((item) => (
                <Link
                  key={item.key}
                  to={item.to as '/'}
                  onClick={() => onOpenChange(false)}
                  className="flex h-11 items-center gap-3 rounded-control px-2.5 text-body font-medium text-ink hover:bg-sunken"
                >
                  <item.icon className="size-4.5 text-ink-3" /> {item.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
};
