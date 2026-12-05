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

const Redirect = z.object({ session: Session, redirectTo: z.string() });

export const authService = {
  session: () => api('/auth/session', SessionResponse),
  login: (identifier: string, password: string, admin = false) =>
    api('/auth/login', LoginResponse, { method: 'POST', body: { identifier, password, admin } }),
  mfa: (code: string) =>
    api('/auth/mfa', z.object({ ok: z.literal(true), redirectTo: z.string() }), {
      method: 'POST',
      body: { code },
    }),
  logout: () => api('/auth/logout', OkSchema, { method: 'POST' }),
  demoLogin: (userId: string) => api('/auth/demo-login', Redirect, { method: 'POST', body: { userId } }),
  expire: () => api('/auth/expire', OkSchema, { method: 'POST' }),
  register: (body: {
    role: string;
    subtype?: string;
    name: string;
    identifier: string;
    password: string;
    district?: string;
    business?: Record<string, unknown>;
  }) => api('/auth/register', RegisterResponse, { method: 'POST', body }),
  verifyOtp: (userId: string, code: string) =>
    api('/auth/verify-otp', Redirect, { method: 'POST', body: { userId, code } }),
  forgot: (identifier: string) =>
    api('/auth/forgot', z.object({ ok: z.literal(true), maskedTarget: z.string(), demoCode: z.string() }), {
      method: 'POST',
      body: { identifier },
    }),
  reset: (code: string, password: string) =>
    api('/auth/reset', OkSchema, { method: 'POST', body: { code, password } }),
  switchWorkspace: (workspace: string) =>
    api('/auth/switch-workspace', z.object({ ok: z.literal(true), redirectTo: z.string() }), {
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
  applications: () => api('/me/applications', items(RoleApplication)),
  applyRole: (body: {
    role: 'partner' | 'professional';
    subtype: string;
    profile: Record<string, string>;
    documentIds: string[];
  }) => api('/me/applications', RoleApplication, { method: 'POST', body }),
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
