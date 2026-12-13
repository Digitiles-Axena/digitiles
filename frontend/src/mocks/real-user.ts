/**
 * Mixed mode (some areas on the real backend, the rest on the mock API): when sign-in is real, the mock API has no
 * session cookie of its own, so every mock-only area (cart, RFQs, orders, saved, notifications…) answered 401 to a
 * signed-in customer. The mock API instead recognises the real user from the backend's token and gives them their
 * own, empty mock account, so those areas work as for a new customer. No demo data is shown to real users.
 *
 * The token is not verified here: the mock API is a browser-side stand-in, and the backend checks the token itself
 * on every real call.
 */
import type { User } from '@/contracts';
import { isReal } from '@/services/real/config';
import { getToken, realProfile, tokenExpiry } from '@/services/real/token';
import { commit, getDb } from './db';

function claims(token: string): { sub?: unknown; roles?: unknown } | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      sub?: unknown;
      roles?: unknown;
    };
  } catch {
    return null;
  }
}

/** The mock account standing in for the signed-in real user, or null (not mixed mode, signed out, expired). */
export function realUser(): (User & { password: string }) | null {
  if (typeof window === 'undefined' || !isReal('auth')) return null;
  const token = getToken();
  if (!token) return null;
  const exp = tokenExpiry(token);
  if (exp !== null && exp < Date.now()) return null;
  const c = claims(token);
  if (!c || (typeof c.sub !== 'number' && typeof c.sub !== 'string')) return null;
  const id = `real-${c.sub}`;
  const roles = Array.isArray(c.roles) ? c.roles : [];
  const profile = realProfile();
  const db = getDb();
  let user = db.users.find((u) => u.id === id);
  if (!user) {
    user = {
      id,
      name: profile?.name ?? 'Customer',
      email: profile?.email,
      status: 'active',
      roles: roles.includes('CUSTOMER') ? [{ role: 'customer', status: 'approved' }] : [],
      defaultWorkspace: roles.includes('CUSTOMER') ? 'customer' : null,
      createdAt: new Date().toISOString(),
      // Never usable for a mock sign-in.
      password: crypto.randomUUID(),
    };
    db.users.push(user);
    commit();
  } else if (profile && (user.name !== profile.name || user.email !== profile.email)) {
    user.name = profile.name;
    user.email = profile.email;
    commit();
  }
  return user;
}
