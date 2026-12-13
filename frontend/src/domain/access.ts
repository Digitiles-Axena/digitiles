import type { RoleMembership, Workspace } from '@/contracts';

export const WORKSPACE_HOME: Record<Workspace, string> = {
  customer: '/account',
  partner: '/partner',
  professional: '/pro',
  admin: '/admin',
};

/** Approved, active roles only. Pending / rejected / needs_info / suspended are unreachable (Section 5 rule 3). */
export function approvedWorkspaces(
  roles: RoleMembership[],
  accountStatus: 'active' | 'suspended' | 'unverified' = 'active',
): Workspace[] {
  if (accountStatus !== 'active') return [];
  return roles.filter((r) => r.status === 'approved').map((r) => r.role);
}

/**
 * Login routing: one approved role → open it; several → backend-designated default (if approved) else first approved;
 * none → the most relevant status page.
 */
export function resolveLanding(
  roles: RoleMembership[],
  defaultWorkspace: Workspace | null,
  accountStatus: 'active' | 'suspended' | 'unverified' = 'active',
): string {
  if (accountStatus === 'suspended') return '/account/suspended';
  if (accountStatus === 'unverified') return '/register/verify';
  const ws = approvedWorkspaces(roles, accountStatus);
  if (ws.length === 1) return WORKSPACE_HOME[ws[0]];
  if (ws.length > 1)
    return WORKSPACE_HOME[defaultWorkspace && ws.includes(defaultWorkspace) ? defaultWorkspace : ws[0]];
  const pending = roles.find((r) => r.role === 'partner' || r.role === 'professional');
  if (pending) return pending.role === 'partner' ? '/partner' : '/pro'; // gateway shows the pending/rejected state
  return '/account';
}

export type GuardResult =
  | { allow: true }
  | {
      allow: false;
      reason: 'unauthenticated' | 'pending' | 'rejected' | 'needs_info' | 'suspended' | 'no_role';
    };

export function guardWorkspace(roles: RoleMembership[] | null, ws: Workspace): GuardResult {
  if (!roles) return { allow: false, reason: 'unauthenticated' };
  const m = roles.find((r) => r.role === ws);
  if (!m) return { allow: false, reason: 'no_role' };
  if (m.status === 'approved') return { allow: true };
  return { allow: false, reason: m.status };
}
