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
import { api, items, OkSchema } from './http';
import { isReal } from './real/config';
import { realAuth } from './real/auth';
import { realRoles } from './real/roles';

const Redirect = z.object({ session: Session, redirectTo: z.string() });

export const authService = {
  session: () => (isReal('auth') ? realAuth.session() : api('/auth/session', SessionResponse)),
  login: (identifier: string, password: string, admin = false) =>
    isReal('auth')
      ? realAuth.login(identifier, password)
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
      : api('/auth/register', RegisterResponse, { method: 'POST', body }),
  verifyOtp: (userId: string, code: string) =>
    isReal('auth')
      ? realAuth.verifyOtp(userId, code)
      : api('/auth/verify-otp', Redirect, { method: 'POST', body: { userId, code } }),
  forgot: (identifier: string) =>
    isReal('auth')
      ? realAuth.forgot(identifier)
      : api(
          '/auth/forgot',
          z.object({ ok: z.literal(true), maskedTarget: z.string(), demoCode: z.string() }),
          {
            method: 'POST',
            body: { identifier },
          },
        ),
  reset: (code: string, password: string) =>
    isReal('auth')
      ? realAuth.reset(code, password)
      : api('/auth/reset', OkSchema, { method: 'POST', body: { code, password } }),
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
