'use client';
import { useTranslations } from 'next-intl';
import {
  CalendarCheck,
  FolderKanban,
  Images,
  LayoutDashboard,
  Settings,
  Star,
  UserRound,
  Wrench,
} from 'lucide-react';
import { WorkspaceGuard } from '@/components/layout/guard';
import { WorkspaceShell, type NavItem } from '@/components/layout/workspace-shell';

const RAIL: NavItem[] = [
  { key: 'overview', href: '/pro', icon: LayoutDashboard, exact: true, mobile: true },
  { key: 'requests', href: '/pro/requests', icon: CalendarCheck, mobile: true },
  { key: 'projects', href: '/pro/projects', icon: FolderKanban, mobile: true },
  { key: 'services', href: '/pro/services', icon: Wrench },
  { key: 'portfolio', href: '/pro/portfolio', icon: Images },
  { key: 'reviews', href: '/pro/reviews', icon: Star },
  { key: 'profile', href: '/pro/profile', icon: UserRound },
  { key: 'settings', href: '/pro/settings', icon: Settings },
];
const TOP = RAIL.filter((x) => ['overview', 'requests', 'projects', 'profile'].includes(x.key));

export default function ProLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  return (
    <WorkspaceGuard workspace="professional">
      <WorkspaceShell workspace="professional" label={t('workspace.professional')} rail={RAIL} top={TOP}>
        {children}
      </WorkspaceShell>
    </WorkspaceGuard>
  );
}
