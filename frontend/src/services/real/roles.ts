import { z } from 'zod';
import type { Role, RoleApplication } from '@/contracts';
import { ApiError } from '../http';
import { realApi } from './http';
import {
  BackendAdminApplication,
  BackendApplicationCreated,
  BackendDecision,
  BackendMyApplication,
} from './schemas';
import { mapStatus, toBackendRole } from './mappers';
import { getToken } from './token';

const roleToFrontend = (r: string): { role: Role; subtype: string } => {
  if (r === 'LOGISTICS') return { role: 'partner', subtype: 'transport' };
  if (r === 'PARTNER') return { role: 'partner', subtype: 'dealer' };
  if (r === 'PROFESSIONAL') return { role: 'professional', subtype: '' };
  return { role: 'customer', subtype: '' };
};

type Backend = {
  id: number;
  role: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note?: string | null;
  appliedAt: string;
  reviewedAt?: string | null;
};

function toApplication(a: Backend, userId: string, applicantName: string): RoleApplication {
  const { role, subtype } = roleToFrontend(a.role);
  const status = mapStatus(a.status);
  return {
    id: String(a.id),
    userId,
    applicantName,
    role,
    subtype,
    kind: 'initial',
    status,
    profile: a.note ? { note: a.note } : {},
    documents: [],
    submittedAt: a.appliedAt,
    decisions:
      status === 'pending' || !a.reviewedAt ? [] : [{ status, reason: '', by: 'admin', at: a.reviewedAt }],
  };
}

export const realRoles = {
  async mine(): Promise<{ items: RoleApplication[] }> {
    const rows = await realApi('/role-applications/mine', z.array(BackendMyApplication));
    const uid = userIdFromToken();
    return { items: rows.map((a) => toApplication(a, uid, '')) };
  },

  async apply(body: { role: 'partner' | 'professional'; subtype: string; profile: Record<string, string> }) {
    const role = toBackendRole(body.role, body.subtype);
    if (!role) throw new ApiError('VALIDATION', 400, { bn: 'ভূমিকা সঠিক নয়।', en: 'Invalid role.' });
    const note = Object.values(body.profile).filter(Boolean).join(' | ');
    const created = await realApi('/role-applications', BackendApplicationCreated, {
      method: 'POST',
      body: { role, note: note || undefined },
    });
    return toApplication({ ...created, note, appliedAt: new Date().toISOString() }, userIdFromToken(), '');
  },

  async adminList(q: { role?: string; status?: string } = {}) {
    const status = q.status ? q.status.toUpperCase() : 'PENDING';
    const rows = await realApi('/admin/role-applications', z.array(BackendAdminApplication), {
      query: { status },
    });
    let items = rows.map((a) =>
      toApplication({ ...a, status: a.status }, String(a.user.id), a.user.username),
    );
    if (q.role) items = items.filter((a) => a.role === q.role);
    return { items, page: 1, pageSize: items.length, total: items.length };
  },

  /** The backend has no single-application endpoint; look the id up across the three status lists. */
  async adminGet(id: string) {
    for (const status of ['PENDING', 'APPROVED', 'REJECTED']) {
      const rows = await realApi('/admin/role-applications', z.array(BackendAdminApplication), {
        query: { status },
      });
      const hit = rows.find((a) => String(a.id) === id);
      if (hit) return toApplication(hit, String(hit.user.id), hit.user.username);
    }
    throw new ApiError('NOT_FOUND', 404, { bn: 'আবেদন পাওয়া যায়নি।', en: 'Application not found.' });
  },

  async decide(id: string, decision: string) {
    const d = decision.toLowerCase();
    if (d !== 'approved' && d !== 'rejected')
      throw new ApiError('VALIDATION', 400, {
        bn: 'এই সংস্করণে শুধু অনুমোদন বা প্রত্যাখ্যান করা যায়।',
        en: 'The backend supports only approve or reject.',
      });
    await realApi(`/admin/role-applications/${encodeURIComponent(id)}`, BackendDecision, {
      method: 'PATCH',
      body: { decision: d.toUpperCase() },
    });
    return realRoles.adminGet(id);
  },
};

function userIdFromToken(): string {
  try {
    const t = getToken();
    const payload = t?.split('.')[1];
    if (!payload) return '';
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: number | string };
    return json.sub != null ? String(json.sub) : '';
  } catch {
    return '';
  }
}
