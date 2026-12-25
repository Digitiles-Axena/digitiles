import { z } from 'zod';
import {
  LoginResponse,
  Notification,
  RegisterResponse,
  Session,
  SessionResponse,
  Address,
  RoleApplication,
  User,
} from '@/contracts';
import { api, ApiError, items, OkSchema } from './http';
import { isTeamEmail } from '@/lib/demo';
import { isReal } from './real/config';
import { realAuth } from './real/auth';
import { realRoles } from './real/roles';

const Redirect = z.object({ session: Session, redirectTo: z.string() });

/**
 * Allowlisted team accounts live in the shared server store (/api/team-auth),
 * never in the browser-local mock DB, so register/login/reset agree on every
 * device. The MSW service worker does not intercept this path.
 */
async function teamApi<S extends z.ZodTypeAny>(action: string, body: object, schema: S): Promise<z.output<S>> {
  const res = await fetch('/api/team-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ action, ...body }),
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = z
      .object({ code: z.string(), message: z.object({ bn: z.string(), en: z.string() }) })
      .safeParse(json);
    if (parsed.success)
      throw new ApiError(parsed.data.code as never, res.status, parsed.data.message);
    throw new ApiError('SERVER_ERROR', res.status, { bn: 'সার্ভারে সমস্যা হয়েছে।', en: 'Something went wrong on the server.' });
  }
  return schema.parse(json);
}

export const authService = {
  session: () => (isReal('auth') ? realAuth.session() : api('/auth/session', SessionResponse)),
  login: (identifier: string, password: string, admin = false) =>
    isReal('auth')
      ? realAuth.login(identifier, password)
      : !admin && isTeamEmail(identifier)
        ? teamApi('login', { identifier, password }, LoginResponse)
        : api('/auth/login', LoginResponse, { method: 'POST', body: { identifier, password, admin } }),
  mfa: (code: string) =>
    isReal('auth')
      ? realAuth.mfa(code)
      : api('/auth/mfa', z.object({ ok: z.literal(true), redirectTo: z.string() }), {
          method: 'POST',
          body: { code },
        }),
  logout: () => (isReal('auth') ? realAuth.logout() : api('/auth/logout', OkSchema, { method: 'POST' })),
  demoLogin: (userId: string) =>
    isReal('auth')
      ? realAuth.demoLogin(userId)
      : api('/auth/demo-login', Redirect, { method: 'POST', body: { userId } }),
  expire: () => (isReal('auth') ? realAuth.expire() : api('/auth/expire', OkSchema, { method: 'POST' })),
  register: (body: {
    role: string;
    subtype?: string;
    name: string;
    identifier: string;
    password: string;
    district?: string;
    business?: Record<string, unknown>;
  }) =>
    isReal('auth')
      ? realAuth.register(body)
      : isTeamEmail(body.identifier)
        ? teamApi('register', body, RegisterResponse)
        : api('/auth/register', RegisterResponse, { method: 'POST', body }),
  verifyOtp: (userId: string, code: string) =>
    isReal('auth')
      ? realAuth.verifyOtp(userId, code)
      : userId.startsWith('u-team-')
        ? teamApi('verify-otp', { userId, code }, Redirect)
        : api('/auth/verify-otp', Redirect, { method: 'POST', body: { userId, code } }),
  forgot: (identifier: string) =>
    isReal('auth')
      ? realAuth.forgot(identifier)
      : isTeamEmail(identifier)
        ? teamApi(
            'forgot',
            { identifier },
            z.object({ ok: z.literal(true), maskedTarget: z.string(), demoCode: z.string() }),
          )
        : api(
            '/auth/forgot',
            z.object({ ok: z.literal(true), maskedTarget: z.string(), demoCode: z.string() }),
            { method: 'POST', body: { identifier } },
          ),
  reset: (code: string, password: string, identifier = '') =>
    isReal('auth')
      ? realAuth.reset(code, password)
      : isTeamEmail(identifier)
        ? teamApi('reset', { identifier, code, password }, OkSchema)
        : api('/auth/reset', OkSchema, { method: 'POST', body: { identifier, code, password } }),
  /** Own-password change: backend verifies current password; nothing is stored client-side. */
  changePassword: (currentPassword: string, newPassword: string) =>
    isReal('auth')
      ? realAuth.changePassword(currentPassword, newPassword)
      : api('/auth/change-password', OkSchema, {
          method: 'POST',
          body: { currentPassword, newPassword },
        }),
  switchWorkspace: (workspace: string) =>
    isReal('auth')
      ? realAuth.switchWorkspace(workspace)
      : api('/auth/switch-workspace', z.object({ ok: z.literal(true), redirectTo: z.string() }), {
          method: 'POST',
          body: { workspace },
        }),
};

export const meService = {
  notifications: () => api('/me/notifications', items(Notification)),
  markAllRead: () => api('/me/notifications/read', OkSchema, { method: 'POST' }),
  updateProfile: (body: { name?: string; district?: string }) =>
    api('/me/profile', OkSchema, { method: 'PATCH', body }),
  addresses: () => api('/me/addresses', items(Address)),
  addAddress: (a: Omit<Address, 'id'>) => api('/me/addresses', Address, { method: 'POST', body: a }),
  removeAddress: (id: string) => api(`/me/addresses/${id}`, OkSchema, { method: 'DELETE' }),
  applications: () =>
    isReal('role-applications') ? realRoles.mine() : api('/me/applications', items(RoleApplication)),
  applyRole: (body: {
    role: 'partner' | 'professional';
    subtype: string;
    profile: Record<string, string>;
    documentIds: string[];
  }) =>
    isReal('role-applications')
      ? realRoles.apply(body)
      : api('/me/applications', RoleApplication, { method: 'POST', body }),
  stats: () =>
    api(
      '/me/stats',
      z.object({
        inquiries: z.number(),
        newQuotations: z.number(),
        activeOrders: z.number(),
        saved: z.number(),
      }),
    ),
};

export const uploadService = {
  /** Type and size are validated client-side before this call (UploadControl). */
  upload: (file: { name: string; size: number; type: string }) =>
    api('/uploads', z.object({ id: z.string(), name: z.string(), sizeKb: z.number(), scan: z.string() }), {
      method: 'POST',
      body: file,
    }),
};

export type { User };
