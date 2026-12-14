import { describe, expect, it } from 'vitest';
import type { Session } from '@/contracts';
import { adminAccess, normalisePermissions } from '@/domain/admin-permissions';

const session = (admin?: Session['admin']): Session => ({
  user: { id: '1', name: 'Admin' },
  roles: [{ role: 'admin', status: 'approved' }],
  workspaces: ['admin'],
  defaultWorkspace: 'admin',
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  mfaPending: false,
  admin,
});

describe('adminAccess', () => {
  it('main admin can do everything including sub-admin management', () => {
    const a = adminAccess(session({ level: 'main', permissions: [] }));
    expect(a.isMain).toBe(true);
    expect(a.can('reports.read')).toBe(true);
    expect(a.can('sub_admins.manage')).toBe(true);
  });
  it('legacy session without admin info defaults to the sole main admin', () => {
    expect(adminAccess(session()).isMain).toBe(true);
  });
  it('sub-admin sees only granted permissions, aliases normalised', () => {
    const a = adminAccess(session({ level: 'sub', permissions: ['applications.read', 'audit.read'] }));
    expect(a.isMain).toBe(false);
    expect(a.can('applications.decide')).toBe(true);
    expect(a.can('audit.read')).toBe(true);
    expect(a.can('reports.read')).toBe(false);
    expect(a.can('users.read')).toBe(false);
  });
  it('sub-admin management can never be delegated', () => {
    const a = adminAccess(session({ level: 'sub', permissions: ['sub_admins.manage', '*'] }));
    expect(a.can('sub_admins.manage')).toBe(false);
    expect(normalisePermissions(['sub_admins.manage']).has('sub_admins.manage')).toBe(false);
  });
  it('non-admin has no access', () => {
    expect(adminAccess(null).can('overview.read')).toBe(false);
  });
});
