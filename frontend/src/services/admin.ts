import { z } from 'zod';
import {
  AdminStats,
  AuditEntry,
  Brand,
  Category,
  Attribute,
  HomepageConfig,
  Lead,
  ModerationCase,
  Order,
  PermissionPolicy,
  Product,
  Partner,
  ReportSeries,
  RoleApplication,
  Rfq,
  SignedUrl,
  SubAdmin,
  SystemConfig,
  User,
  paged,
} from '@/contracts';
import { isReal } from './real/config';
import { realRoles } from './real/roles';
import { realAdminCatalog, type AdminProductInput } from './real/admin-catalog';
import { api, OkSchema } from './http';

export const adminService = {
  stats: () => api('/admin/stats', AdminStats),
  users: (q: { q?: string; role?: string; status?: string; subtype?: string; page?: number; pageSize?: number } = {}) =>
    api('/admin/users', paged(User), { query: q }),
  user: (id: string) =>
    api(
      `/admin/users/${id}`,
      z.object({ user: User, applications: z.array(RoleApplication), audit: z.array(AuditEntry) }),
    ),
  setUserStatus: (id: string, status: 'active' | 'suspended', reason: string) =>
    api(`/admin/users/${id}/status`, OkSchema, { method: 'POST', body: { status, reason } }),
  setRoleStatus: (id: string, role: string, status: string, reason: string) =>
    api(`/admin/users/${id}/roles`, OkSchema, { method: 'POST', body: { role, status, reason } }),
  applications: (q: { role?: string; status?: string; kind?: string } = {}) =>
    isReal('role-applications')
      ? realRoles.adminList(q)
      : api('/admin/applications', paged(RoleApplication), { query: q }),
  application: (id: string) =>
    isReal('role-applications') ? realRoles.adminGet(id) : api(`/admin/applications/${id}`, RoleApplication),
  decide: (id: string, decision: string, reason: string, checklist: string[]) =>
    isReal('role-applications')
      ? realRoles.decide(id, decision)
      : api(`/admin/applications/${id}/decision`, RoleApplication, {
          method: 'POST',
          body: { decision, reason, checklist },
        }),
  documentUrl: (id: string) => api(`/admin/documents/${id}/url`, SignedUrl),
  moderation: (status?: string) => api('/admin/moderation', paged(ModerationCase), { query: { status } }),
  moderationCase: (id: string) =>
    api(
      `/admin/moderation/${id}`,
      z.object({
        product: Product,
        partner: Partner.optional(),
        brand: Brand.optional(),
        category: Category.optional(),
        missing: z.array(z.string()),
        history: z.array(AuditEntry),
      }),
    ),
  moderate: (id: string, decision: string, reason: string) =>
    api(`/admin/moderation/${id}/decision`, Product, { method: 'POST', body: { decision, reason } }),
  catalog: () =>
    isReal('admin-catalog')
      ? realAdminCatalog.catalog()
      : api(
          '/admin/catalog',
          z.object({ categories: z.array(Category), brands: z.array(Brand), attributes: z.array(Attribute) }),
        ),
  addBrand: (body: { name: string; origin: string; verified: boolean }) =>
    isReal('admin-catalog')
      ? realAdminCatalog.addBrand(body)
      : api('/admin/brands', Brand, { method: 'POST', body }),
  /** Live backend only: POST /api/admin/products. The mock API has no equivalent screen. */
  addProduct: (body: AdminProductInput) => realAdminCatalog.createProduct(body),
  addCategory: (body: { slug: string; nameBn: string; nameEn: string }) =>
    isReal('admin-catalog')
      ? realAdminCatalog.addCategory(body)
      : api('/admin/categories', Category, { method: 'POST', body }),
  rfqs: () => api('/admin/rfqs', paged(Rfq.extend({ quotations: z.number() })), { query: { pageSize: 50 } }),
  orders: (status?: string) => api('/admin/orders', paged(Order), { query: { status, pageSize: 50 } }),
  reports: (period: string) => api('/admin/reports', ReportSeries, { query: { period } }),
  homepage: () => api('/admin/homepage', HomepageConfig),
  saveHomepage: (body: Partial<HomepageConfig>) =>
    api('/admin/homepage', HomepageConfig, { method: 'PUT', body }),
  config: () => api('/admin/config', SystemConfig),
  saveConfig: (body: Partial<SystemConfig>) => api('/admin/config', SystemConfig, { method: 'PUT', body }),
  subAdmins: () =>
    api('/admin/sub-admins', z.object({ items: z.array(SubAdmin), policies: z.array(PermissionPolicy) })),
  addSubAdmin: (body: { name: string; email: string; policy: string }) =>
    api('/admin/sub-admins', SubAdmin, { method: 'POST', body }),
  updateSubAdmin: (id: string, body: { policy?: string; active?: boolean }) =>
    api(`/admin/sub-admins/${id}`, SubAdmin, { method: 'PATCH', body }),
  savePolicy: (id: string, permissions: string[]) =>
    api(`/admin/policies/${id}`, PermissionPolicy, { method: 'PUT', body: { permissions } }),
  audit: (
    q: {
      actor?: string;
      action?: string;
      objectType?: string;
      from?: string;
      to?: string;
      page?: number;
    } = {},
  ) => api('/admin/audit', paged(AuditEntry), { query: q }),
  leads: () => api('/admin/leads', paged(Lead)),
  setLead: (id: string, status: string) =>
    api(`/admin/leads/${id}`, Lead, { method: 'PATCH', body: { status } }),
};
