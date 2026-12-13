'use client';
import { useTranslations } from 'next-intl';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Package,
  Settings,
  Store,
  Truck,
  TrendingUp,
  Eye,
} from 'lucide-react';
import { WorkspaceGuard } from '@/components/layout/guard';
import { WorkspaceShell, type NavItem } from '@/components/layout/workspace-shell';

const RAIL: NavItem[] = [
  { key: 'overview', href: '/partner', icon: LayoutDashboard, exact: true, mobile: true },
  { key: 'products', href: '/partner/products', icon: Package, mobile: true },
  { key: 'inventory', href: '/partner/inventory', icon: Boxes },
  { key: 'inquiries', href: '/partner/inquiries', icon: ClipboardList, mobile: true },
  { key: 'quotations', href: '/partner/quotations', icon: FileText },
  { key: 'orders', href: '/partner/orders', icon: Truck, mobile: true },
  { key: 'deliveries', href: '/partner/deliveries', icon: Truck },
  { key: 'analytics', href: '/partner/analytics', icon: BarChart3, exact: true },
  { key: 'demand', href: '/partner/analytics/demand', icon: TrendingUp },
  { key: 'vizStats', href: '/partner/analytics/visualizer', icon: Eye },
  { key: 'profile', href: '/partner/profile', icon: Store },
  { key: 'settings', href: '/partner/settings', icon: Settings },
];
const TOP: NavItem[] = RAIL.filter((x) => ['overview', 'products', 'inquiries', 'orders'].includes(x.key));

export function PartnerShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  return (
    <WorkspaceGuard workspace="partner">
      <WorkspaceShell workspace="partner" label={t('workspace.partner')} rail={RAIL} top={TOP}>
        {children}
      </WorkspaceShell>
    </WorkspaceGuard>
  );
}
