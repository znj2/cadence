import {
  BarChart3,
  CalendarRange,
  Dumbbell,
  LayoutDashboard,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import type { PageKey } from './types';

export interface NavItem {
  key: PageKey;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: 'overview',
    label: 'Overview',
    shortLabel: 'Today',
    description: 'Your day at a glance',
    icon: LayoutDashboard,
  },
  {
    key: 'planning',
    label: 'Planning',
    shortLabel: 'Plan',
    description: 'Shape your time',
    icon: CalendarRange,
  },
  {
    key: 'study',
    label: 'Study & Focus',
    shortLabel: 'Focus',
    description: 'Deep work, timed',
    icon: Timer,
  },
  {
    key: 'fitness',
    label: 'Fitness',
    shortLabel: 'Fitness',
    description: 'Weekly split and sessions',
    icon: Dumbbell,
  },
  {
    key: 'stats',
    label: 'Stats',
    shortLabel: 'Stats',
    description: 'Patterns over time',
    icon: BarChart3,
  },
];

export const PAGE_META: Record<PageKey, { eyebrow: string; title: string; subtitle: string }> = {
  overview: { eyebrow: 'Today', title: 'Overview', subtitle: 'Everything that matters today, in one calm place.' },
  planning: { eyebrow: 'Time', title: 'Planning', subtitle: 'Give each hour a clear intention.' },
  study: { eyebrow: 'Focus', title: 'Study & Focus', subtitle: 'Protect your attention. Let the timer hold the space.' },
  fitness: { eyebrow: 'Body', title: 'Fitness', subtitle: 'A weekly split that moves with your life.' },
  stats: { eyebrow: 'Patterns', title: 'Stats', subtitle: 'Small choices, seen from above.' },
};
