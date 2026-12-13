/**
 * Simulated session. In the real system the session is an HTTP-only cookie set by the API.
 * The mock cannot set HTTP-only cookies from the browser, so it keeps an opaque id in a
 * first-party cookie (no token, no personal data) and the mock API resolves it.
 */
import type { Session } from '@/contracts';
import { approvedWorkspaces } from '@/domain/access';
import { DEMO_ACCOUNTS } from '@/lib/demo';
import { getDb } from './db';

export const SESSION_COOKIE = 'dt_mock_session';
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
  // Without demo sign-in, a mock session cookie means nothing: anyone can write one, so it is never trusted.
  if (!raw || !DEMO_ACCOUNTS) return null;
  const [userId, exp, mfa, ws] = raw.split('|');
  return { userId, expiresAt: Number(exp), mfaPending: mfa === '1', active: ws || null };
}
export const encodeSession = (
  userId: string,
  mfaPending = false,
  active: string | null = null,
  expiresAt = Date.now() + TTL_MS,
) => `${userId}|${expiresAt}|${mfaPending ? 1 : 0}|${active ?? ''}`;

export function buildSession(userId: string, expiresAt: number, mfaPending: boolean): Session | null {
  const u = getDb().users.find((x) => x.id === userId);
  if (!u) return null;
  return {
    user: { id: u.id, name: u.name, email: u.email, phone: u.phone },
    roles: u.roles,
    workspaces: approvedWorkspaces(u.roles, u.status === 'unverified' ? 'unverified' : u.status),
    defaultWorkspace: u.defaultWorkspace,
    expiresAt: new Date(expiresAt).toISOString(),
    mfaPending,
  };
}
