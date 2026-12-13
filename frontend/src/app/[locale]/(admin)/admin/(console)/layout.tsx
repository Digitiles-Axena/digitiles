'use client';
import { useTranslations } from 'next-intl';
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  Eye,
  FileClock,
  Gauge,
  Grid3x3,

  LayoutTemplate,
  ListChecks,
  PhoneCall,
  Settings,
  ShieldCheck,
  Tags,
  Telescope,
  Users,
} from 'lucide-react';
import { WorkspaceGuard } from '@/components/layout/guard';
import { WorkspaceShell, type NavItem } from '@/components/layout/workspace-shell';

const RAIL: NavItem[] = [
  { key: 'overview', href: '/admin', icon: Gauge, exact: true, mobile: true },
  { key: 'users', href: '/admin/users', icon: Users, mobile: true },
  { key: 'applications', href: '/admin/role-applications', icon: ListChecks },
  { key: 'verification', href: '/admin/verification', icon: ShieldCheck, mobile: true },
  { key: 'moderation', href: '/admin/moderation', icon: BookOpenCheck, mobile: true },
  { key: 'catalog', href: '/admin/catalog', icon: Tags },
  { key: 'oversight', href: '/admin/oversight', icon: Telescope },
  { key: 'reports', href: '/admin/reports', icon: BarChart3 },
  { key: 'content', href: '/admin/content', icon: LayoutTemplate },
  { key: 'leads', href: '/admin/leads', icon: PhoneCall },
  { key: 'audit', href: '/admin/audit', icon: FileClock },
  { key: 'notifications', href: '/admin/notifications', icon: Bell },
  { key: 'settings', href: '/admin/settings', icon: Settings },
  { key: 'vizAssets', href: '/admin/visualizer-assets', icon: Grid3x3 },
   { key: 'vizStats', href: '/admin/visualizer-stats', icon: Eye },

];
const TOP = RAIL.filter((x) => ['overview', 'users', 'verification', 'moderation'].includes(x.key));

export default function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  return (
    <WorkspaceGuard workspace="admin" loginPath="/admin/login">
      <WorkspaceShell workspace="admin" label={t('workspace.admin')} rail={RAIL} top={TOP}>
        {children}
      </WorkspaceShell>
    </WorkspaceGuard>
  );
}
