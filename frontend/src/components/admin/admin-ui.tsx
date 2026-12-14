'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';
import { adminAccess, type AdminPermission } from '@/domain/admin-permissions';
import { useSession } from '@/hooks/use-session';
import { isReal } from '@/services/real/config';
import { Badge } from '@/components/ui/badge';
import { Link } from '@/i18n/navigation';

/** Current admin's main/sub access (UI gating only; backend enforces). */
export function useAdminAccess() {
  const { session } = useSession();
  return React.useMemo(() => adminAccess(session), [session]);
}

/** Renders children only with the permission; otherwise an honest locked note (or nothing). */
export function PermissionGate({
  perm,
  anyOf,
  hide = false,
  children,
}: {
  perm?: AdminPermission | 'sub_admins.manage';
  anyOf?: AdminPermission[];
  hide?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const access = useAdminAccess();
  const ok = perm ? access.can(perm) : anyOf ? access.canAny(anyOf) : access.isMain;
  if (ok) return <>{children}</>;
  if (hide) return null;
  return (
    <div className="card flex items-start gap-3 p-5" role="note">
      <Lock className="mt-0.5 size-5 shrink-0 text-text-muted" aria-hidden />
      <div className="min-w-0">
        <p className="font-semibold">{t('admin.lockedTitle')}</p>
        <p className="mt-1 text-sm text-text-muted">{t('admin.lockedBody')}</p>
        <Link href="/admin" className="mt-2 inline-block text-sm font-semibold text-primary">
          {t('admin.backOverview')}
        </Link>
      </div>
    </div>
  );
}

/** Honest data-source label: mock/demo data is never presented as live business data. */
export function DataSourceBadge() {
  const t = useTranslations();
  const live = isReal('auth');
  return (
    <Badge tone={live ? 'verified' : 'pending'}>{live ? t('admin.liveData') : t('admin.demoData')}</Badge>
  );
}

export function AdminLevelBadge() {
  const t = useTranslations();
  const access = useAdminAccess();
  if (!access.level) return null;
  return (
    <Badge tone={access.isMain ? 'dark' : 'primary'}>
      {access.isMain ? t('admin.mainAdmin') : t('admin.subAdmin')}
    </Badge>
  );
}

/** Dependency-free bar chart. Values are real API numbers; empty series shows an empty state. */
export function BarChart({
  points,
  label,
  format,
}: {
  points: { label: string; value: number; value2?: number }[];
  label: string;
  format: (n: number) => string;
}) {
  const t = useTranslations();
  if (!points.length || points.every((p) => !p.value && !p.value2))
    return <p className="py-8 text-center text-sm text-text-muted">{t('admin.noDataYet')}</p>;
  const max = Math.max(1, ...points.flatMap((p) => [p.value, p.value2 ?? 0]));
  return (
    <div>
      <div className="flex h-40 items-end gap-1 sm:gap-2" role="img" aria-label={label}>
        {points.map((p) => (
          <div key={p.label} className="flex min-w-0 flex-1 items-end justify-center gap-0.5">
            <div
              className="w-full max-w-6 rounded-t bg-primary"
              style={{ height: `${Math.max(2, (p.value / max) * 100)}%` }}
              title={`${p.label}: ${format(p.value)}`}
            />
            {p.value2 !== undefined && (
              <div
                className="w-full max-w-6 rounded-t bg-navy/70"
                style={{ height: `${Math.max(2, (p.value2 / max) * 100)}%` }}
                title={`${p.label}: ${format(p.value2)}`}
              />
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1 sm:gap-2" aria-hidden>
        {points.map((p) => (
          <p key={p.label} className="min-w-0 flex-1 truncate text-center text-2xs text-text-muted">
            {p.label}
          </p>
        ))}
      </div>
    </div>
  );
}

/** Horizontal funnel/share row with a proportional bar (no overlap on mobile). */
export function ShareRow({ label, value, max, display }: { label: string; value: number; max: number; display: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
      <span className="truncate text-sm">{label}</span>
      <span className="text-sm font-semibold">{display}</span>
      <div className="col-span-2 h-2 overflow-hidden rounded-pill bg-fill-subtle">
        <div className="h-full rounded-pill bg-primary" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
      </div>
    </div>
  );
}
