import { z } from 'zod';
import {
  Booking,
  Professional,
  ProService,
  ProStats,
  Review,
  RoleApplication,
  RoleMembership,
  paged,
} from '@/contracts';
import { api, items } from './http';

export const ProMe = z.object({
  membership: RoleMembership.nullable(),
  professional: Professional.nullable(),
  application: RoleApplication.nullable(),
});

export const proService = {
  me: () => api('/pro/me', ProMe),
  stats: () => api('/pro/stats', ProStats),
  updateProfile: (body: Record<string, unknown>) =>
    api('/pro/profile', Professional, { method: 'PATCH', body }),
  addService: (body: Record<string, unknown>) => api('/pro/services', ProService, { method: 'POST', body }),
  updateService: (id: string, body: Record<string, unknown>) =>
    api(`/pro/services/${id}`, ProService, { method: 'PATCH', body }),
  addPortfolio: (body: Record<string, unknown>) =>
    api('/pro/portfolio', z.object({ id: z.string() }).passthrough(), { method: 'POST', body }),
  requests: (status?: string) => api('/pro/requests', paged(Booking), { query: { status } }),
  booking: (id: string) => api(`/pro/bookings/${id}`, Booking),
  setBookingStatus: (id: string, to: string, extra: { reason?: string; quote?: number } = {}) =>
    api(`/pro/bookings/${id}/status`, Booking, { method: 'POST', body: { to, ...extra } }),
  reviews: () => api('/pro/reviews', items(Review)),
};
