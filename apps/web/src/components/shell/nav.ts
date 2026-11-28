import type { SessionView } from '@repo/api';
import {
  BookOpenIcon,
  ChartNoAxesColumnIcon,
  CompassIcon,
  HomeIcon,
  InboxIcon,
  LayersIcon,
  type LucideIcon,
  UsersIcon,
} from 'lucide-react';

export interface NavItem {
  readonly label: string;
  readonly to: string;
  readonly icon: LucideIcon;
  readonly badge?: 'inbox';
  readonly key: string;
}

export interface NavGroup {
  readonly label: string | null;
  readonly items: ReadonlyArray<NavItem>;
}

/**
 * Clean 2-section navigation:
 * 1. Core workspace (4 items everyone uses: Home, Plans, Skills & Attributes, Feedback).
 * 2. Role-gated destinations (People & Coaching, Directory, Program).
 */
export const navFor = (session: SessionView): ReadonlyArray<NavGroup> => {
  const { relations, grants } = session;
  const coreItems: Array<NavItem> = [
    { key: 'home', label: 'Home', to: '/', icon: HomeIcon },
    { key: 'plans', label: 'Plans', to: '/plans', icon: LayersIcon },
    { key: 'skills', label: 'Skills & attributes', to: '/skills', icon: CompassIcon },
    {
      key: 'feedback',
      label: 'Feedback',
      to: '/feedback',
      icon: InboxIcon,
      ...(relations.canObserve ? { badge: 'inbox' as const } : {}),
    },
  ];

  const workspaceItems: Array<NavItem> = [];
  if (relations.hasReports || relations.isCoach || relations.hasCoachees) {
    workspaceItems.push({
      key: 'coaching',
      label: 'People & coaching',
      to: '/coaching',
      icon: UsersIcon,
    });
  }
  workspaceItems.push({
    key: 'people',
    label: 'Directory',
    to: '/people',
    icon: BookOpenIcon,
  });

  const hasProgram = grants.includes('tenant_admin') || grants.includes('program_owner');
  if (hasProgram) {
    workspaceItems.push({
      key: 'program',
      label: 'Program',
      to: '/program',
      icon: ChartNoAxesColumnIcon,
    });
  }

  return [
    { label: null, items: coreItems },
    { label: 'Organization', items: workspaceItems },
  ];
};
