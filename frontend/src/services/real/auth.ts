import type { RoleApplication } from '@/contracts';
import { ApiError } from '../http';
import { realApi, notImplemented } from './http';
import { BackendAuth, BackendUser, BackendApplicationCreated } from './schemas';
import { mapSession, toBackendRole } from './mappers';
import { z } from 'zod';
import { getToken, setRealProfile, setToken } from './token';

const NOT_SIGNED_IN = { session: null } as const;

export const realAuth = {
  /** Rebuilds the frontend session from GET /auth/me. No token means signed out. */
  async session() {
    const token = getToken();
    if (!token) return NOT_SIGNED_IN;
    try {
      const me = await realApi('/auth/me', BackendUser);
      setRealProfile({ name: me.username, email: me.email });
      return { session: mapSession(me, token).session };
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) {
        setToken(null);
        return NOT_SIGNED_IN;
      }
      throw e;
    }
  },

  /** The backend logs in by email only (no phone login, no admin flag, no MFA). */
  async login(identifier: string, password: string) {
    if (!identifier.includes('@'))
      throw new ApiError('VALIDATION', 400, {
        bn: 'এই সংস্করণে শুধু ইমেইল দিয়ে সাইন ইন করা যায়।',
        en: 'Please sign in with your email address.',
      });
    const r = await realApi('/auth/login', BackendAuth, {
      method: 'POST',
      body: { email: identifier, password },
    });
    setToken(r.token);
    setRealProfile({ name: r.user.username, email: r.user.email });
    return mapSession(r.user, r.token);
  },

  logout: async () => {
    setToken(null);
    return { ok: true as const };
  },

  /**
   * Backend register creates a CUSTOMER and returns a token (no OTP). For partner/professional signups we then
   * file the role application, so the account starts as a customer and waits for admin approval.
   */
  async register(body: {
    role: string;
    subtype?: string;
    name: string;
    identifier: string;
    password: string;
    district?: string;
    business?: Record<string, unknown>;
  }) {
    if (!body.identifier.includes('@'))
      throw new ApiError('VALIDATION', 400, {
        bn: 'নিবন্ধনের জন্য ইমেইল ঠিকানা দিন।',
        en: 'Please register with an email address.',
      });
    const r = await realApi('/auth/register', BackendAuth, {
      method: 'POST',
      body: { username: body.name, email: body.identifier, password: body.password },
    });
    setToken(r.token);
    setRealProfile({ name: r.user.username, email: r.user.email });
    const role = toBackendRole(body.role, body.subtype);
    if (role) {
      const note = [body.subtype, body.district, ...Object.values(body.business ?? {})]
        .filter((v) => typeof v === 'string' && v)
        .join(' | ');
      await realApi('/role-applications', BackendApplicationCreated, {
        method: 'POST',
        body: { role, note: note || undefined },
      });
    }
    const { redirectTo } = mapSession(r.user, r.token);
    return {
      userId: String(r.user.id),
      verificationChannel: 'email' as const,
      maskedTarget: r.user.email,
      verified: true,
      redirectTo,
    };
  },

  /** POST /api/auth/change-password — backend must verify current, hash new, revoke other sessions. */
  changePassword: (currentPassword: string, newPassword: string) =>
    realApi('/auth/change-password', z.object({ ok: z.literal(true) }).passthrough(), {
      method: 'POST',
      body: { currentPassword, newPassword },
      auth: true,
    }),

  // The backend has no MFA, OTP, password reset, demo accounts or workspace switching yet.
  mfa: async (_code: string): Promise<never> => {
    throw notImplemented('Two-step verification');
  },
  demoLogin: async (_userId: string): Promise<never> => {
    throw notImplemented('Demo sign-in');
  },
  verifyOtp: async (_userId: string, _code: string): Promise<never> => {
    throw notImplemented('Code verification');
  },
  forgot: async (_identifier: string): Promise<never> => {
    throw notImplemented('Password reset');
  },
  reset: async (_code: string, _password: string): Promise<never> => {
    throw notImplemented('Password reset');
  },
  switchWorkspace: async (workspace: string) => ({
    ok: true as const,
    redirectTo: `/${workspace === 'customer' ? 'account' : workspace}`,
  }),
  expire: async () => {
    setToken(null);
    return { ok: true as const };
  },
};

export type RealAuth = typeof realAuth;
export type { RoleApplication };
