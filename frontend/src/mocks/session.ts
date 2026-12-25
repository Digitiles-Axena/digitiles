/**
 * Simulated session. In the real system the session is an HTTP-only cookie set by the API.
 * The mock cannot set HTTP-only cookies from the browser, so it keeps an opaque id in a
 * first-party cookie (no token, no personal data) and the mock API resolves it.
 */
import type { Session } from '@/contracts';
import { approvedWorkspaces } from '@/domain/access';
import { DEMO_ACCOUNTS, JUDGE_DEMO, isTeamEmail } from '@/lib/demo';
import { getDb } from './db';
import { SESSION_COOKIE, teamEmailFromUserId } from '@/lib/team-auth-shared';

export { SESSION_COOKIE };

const TTL_MS = 8 * 3_600_000;

export function readCookie(request?: Request): string | null {
  const header = request?.headers.get('cookie') ?? (typeof document !== 'undefined' ? document.cookie : '');
  const m = header.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export function writeCookie(value: string | null) {
  if (typeof document === 'undefined') return;
  document.cookie = value
    ? `${SESSION_COOKIE}=${encodeURIComponent(value)}; path=/; SameSite=Lax; max-age=${TTL_MS / 1000}`
    : `${SESSION_COOKIE}=; path=/; SameSite=Lax; max-age=0`;
}

/** cookie format: userId|expiresAtMs|mfa(0/1)|activeWorkspace */
export function parseSession(raw: string | null) {
  if (!raw) return null;
  const [userId, exp, mfa, ws, name] = raw.split('|');
  // Without demo sign-in, a mock session cookie means nothing: anyone can write one, so it is never trusted.
  // Judge Demo trusts only the five judge demo accounts (mock data only).
  // Team allowlist sign-up: trust a session only for a registered allowlisted team email.
  // Shared team accounts carry their allowlisted email in the id: no mock-DB
  // lookup (and no fixture seed on a cold Worker isolate) needed to trust it.
  const isTeam =
    !!teamEmailFromUserId(userId ?? '') ||
    // Legacy browser-local team registrations from before the shared store.
    (!!userId && /^u-\d+$/.test(userId) && isTeamEmail(getDb().users.find((u) => u.id === userId)?.email ?? ''));
  if (!DEMO_ACCOUNTS && !(JUDGE_DEMO && userId?.startsWith('u-judge-')) && !isTeam) return null;
  return {
    userId,
    expiresAt: Number(exp),
    mfaPending: mfa === '1',
    active: ws || null,
    name: name ? decodeURIComponent(name) : undefined,
  };
}
export const encodeSession = (
  userId: string,
  mfaPending = false,
  active: string | null = null,
  expiresAt = Date.now() + TTL_MS,
) => `${userId}|${expiresAt}|${mfaPending ? 1 : 0}|${active ?? ''}`;

export function buildSession(
  userId: string,
  expiresAt: number,
  mfaPending: boolean,
  name?: string,
): Session | null {
  const teamEmail = teamEmailFromUserId(userId);
  if (teamEmail) {
    return {
      user: { id: userId, name: name || teamEmail.split('@')[0], email: teamEmail },
      roles: [{ role: 'customer', status: 'approved' }],
      workspaces: ['customer'],
      defaultWorkspace: 'customer',
      expiresAt: new Date(expiresAt).toISOString(),
      mfaPending,
    };
  }
  const db = getDb();
  const u = db.users.find((x) => x.id === userId);
  if (!u) return null;
  // Main vs sub admin: a matching active sub-admin record decides. super_admin = main;
  // any other policy = sub with only that policy's permissions. No record = sole main admin.
  const sub = db.subAdmins.find((x) => x.active && x.email === u.email);
  const policy = sub ? db.policies.find((x) => x.id === sub.policy) : undefined;
  const admin = !u.roles.some((r) => r.role === 'admin' && r.status === 'approved')
    ? undefined
    : !sub || sub.policy === 'super_admin'
      ? { level: 'main' as const, permissions: ['*'] }
      : { level: 'sub' as const, permissions: policy?.permissions ?? [] };
  return {
    admin,
    user: { id: u.id, name: u.name, email: u.email, phone: u.phone },
    roles: u.roles,
    workspaces: approvedWorkspaces(u.roles, u.status === 'unverified' ? 'unverified' : u.status),
    defaultWorkspace: u.defaultWorkspace,
    expiresAt: new Date(expiresAt).toISOString(),
    mfaPending,
  };
}
