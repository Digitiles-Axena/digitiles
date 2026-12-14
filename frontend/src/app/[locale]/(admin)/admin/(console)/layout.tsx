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
  KeyRound,
  LayoutTemplate,
  ListChecks,
  Network,
  PhoneCall,
  Settings,
  ShieldCheck,
  Tags,
  Telescope,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { AdminPermission } from '@/domain/admin-permissions';
import { useAdminAccess } from '@/components/admin/admin-ui';
import { WorkspaceGuard } from '@/components/layout/guard';
import { WorkspaceShell, type NavItem } from '@/components/layout/workspace-shell';

/**
 * Permission-gated navigation: a sub-admin only sees sections the main admin
 * granted. Overview (their permitted shortcuts) and Security (own password)
 * are always available. Hiding is UX only — the API re-checks every request.
 */
type GatedNavItem = NavItem & { perm?: AdminPermission; anyOf?: AdminPermission[] };
const RAIL: GatedNavItem[] = [
  { key: 'overview', href: '/admin', icon: Gauge, exact: true, mobile: true },
  { key: 'approvals', href: '/admin/approvals', icon: ListChecks, mobile: true, anyOf: ['applications.decide', 'moderation.decide'] },
  { key: 'ecosystem', href: '/admin/ecosystem', icon: Network, mobile: true, anyOf: ['ecosystem.read', 'users.read', 'orders.read'] },
  { key: 'analytics', href: '/admin/analytics', icon: TrendingUp, mobile: true, perm: 'reports.read' },
  { key: 'users', href: '/admin/users', icon: Users, perm: 'users.read' },
  { key: 'applications', href: '/admin/role-applications', icon: ListChecks, perm: 'applications.decide' },
  { key: 'verification', href: '/admin/verification', icon: ShieldCheck, perm: 'applications.decide' },
  { key: 'moderation', href: '/admin/moderation', icon: BookOpenCheck, perm: 'moderation.decide' },
  { key: 'catalog', href: '/admin/catalog', icon: Tags, perm: 'catalog.edit' },
  { key: 'oversight', href: '/admin/oversight', icon: Telescope, perm: 'orders.read' },
  { key: 'reports', href: '/admin/reports', icon: BarChart3, perm: 'reports.read' },
  { key: 'content', href: '/admin/content', icon: LayoutTemplate, perm: 'content.edit' },
  { key: 'leads', href: '/admin/leads', icon: PhoneCall, perm: 'leads.manage' },
  { key: 'audit', href: '/admin/audit', icon: FileClock, perm: 'audit.read' },
  { key: 'notifications', href: '/admin/notifications', icon: Bell, perm: 'notifications.read' },
  { key: 'vizAssets', href: '/admin/visualizer-assets', icon: Grid3x3, perm: 'catalog.edit' },
  { key: 'vizStats', href: '/admin/visualizer-stats', icon: Eye, perm: 'reports.read' },
  // Sub-admin + policy management lives in Settings and is main-admin only (enforced in the page too).
  { key: 'settings', href: '/admin/settings', icon: Settings, anyOf: ['config.edit'] },
  { key: 'security', href: '/admin/security', icon: KeyRound },
];

export default function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const access = useAdminAccess();
  const rail = RAIL.filter(
    (x) => access.isMain || (!x.perm && !x.anyOf) || (x.perm ? access.can(x.perm) : access.canAny(x.anyOf!)),
  );
  const top = rail.filter((x) => ['overview', 'approvals', 'ecosystem', 'analytics'].includes(x.key));
  return (
    <WorkspaceGuard workspace="admin" loginPath="/admin/login">
      <WorkspaceShell workspace="admin" label={t('workspace.admin')} rail={rail} top={top}>
        {children}
      </WorkspaceShell>
    </WorkspaceGuard>
  );
}
