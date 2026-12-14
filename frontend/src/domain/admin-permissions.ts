import type { Session } from '@/contracts';

/**
 * Main vs sub administration (frontend mirror only — the backend must re-check
 * every request; hiding a menu item is never the security boundary).
 *
 * - Main admin (Lekhon): full ecosystem overview/control, business analytics,
 *   and the only account that can create sub-admins or change their policies.
 * - Sub-admin: sees only the sections the main admin granted via a policy.
 *
 * Session contract: backend sends `admin: { level, permissions }`.
 * Until the backend sends it, an approved ADMIN role is the existing sole
 * (main) admin, so it defaults to main — otherwise the owner would be locked
 * out of his own console. As soon as the backend marks an account
 * `level: 'sub'`, only its granted permissions are shown.
 */
export const ADMIN_PERMISSIONS = [
  'overview.read',
  'users.read',
  'users.suspend',
  'applications.decide',
  'moderation.decide',
  'catalog.edit',
  'ecosystem.read',
  'orders.read',
  'reports.read',
  'content.edit',
  'leads.manage',
  'audit.read',
  'notifications.read',
  'config.edit',
] as const;
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

/** Never grantable to a sub-admin: only the main admin manages sub-admins. */
export const MAIN_ONLY_PERMISSION = 'sub_admins.manage';

/** Legacy policy strings already in fixtures/policies → canonical permission. */
const ALIASES: Record<string, AdminPermission[]> = {
  'applications.read': ['applications.decide'],
  'documents.read': ['applications.decide'],
  'products.read': ['moderation.decide'],
  'products.moderate': ['moderation.decide'],
  'rfqs.read': ['orders.read', 'ecosystem.read'],
  'orders.intervene': ['orders.read'],
};

export function normalisePermissions(raw: string[] = []): Set<string> {
  const out = new Set<string>();
  for (const p of raw) {
    if (p === MAIN_ONLY_PERMISSION) continue; // stripped: main-only, never delegated
    if (p === '*') { for (const x of ADMIN_PERMISSIONS) out.add(x); continue; }
    out.add(p);
    for (const a of ALIASES[p] ?? []) out.add(a);
  }
  return out;
}

export interface AdminAccess {
  level: 'main' | 'sub' | null;
  isMain: boolean;
  permissions: Set<string>;
  can: (perm: AdminPermission | typeof MAIN_ONLY_PERMISSION) => boolean;
  canAny: (perms: AdminPermission[]) => boolean;
}

export function adminAccess(session: Session | null | undefined): AdminAccess {
  const isAdmin = !!session?.roles.some((r) => r.role === 'admin' && r.status === 'approved');
  if (!isAdmin)
    return { level: null, isMain: false, permissions: new Set(), can: () => false, canAny: () => false };
  const level = session?.admin?.level ?? 'main';
  const isMain = level === 'main';
  const permissions = isMain
    ? new Set<string>([...ADMIN_PERMISSIONS, MAIN_ONLY_PERMISSION])
    : normalisePermissions(session?.admin?.permissions ?? []);
  const can = (perm: string) => isMain || permissions.has(perm);
  return { level, isMain, permissions, can, canAny: (perms) => perms.some((p) => can(p)) };
}
