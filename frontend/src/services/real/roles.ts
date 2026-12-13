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

type Kind = RoleApplication['kind'];

/** Statuses the backend stores. The frontend's `needs_info` has no backend equivalent. */
const BACKEND_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

type AdminRow = z.infer<typeof BackendAdminApplication>;

/**
 * The backend does not record whether an application is a first verification or a request for an extra role.
 * It is derived instead: an application is an `extension` when the same user already had an APPROVED
 * application submitted before it, otherwise `initial`.
 */
export function classifyKinds<T extends { id: number; status: string; appliedAt: string }>(
  rows: T[],
  userOf: (row: T) => string,
): Map<number, Kind> {
  const byUser = new Map<string, T[]>();
  for (const r of rows) {
    const list = byUser.get(userOf(r)) ?? [];
    list.push(r);
    byUser.set(userOf(r), list);
  }
  const kinds = new Map<number, Kind>();
  for (const list of byUser.values()) {
    const sorted = [...list].sort((a, b) => a.appliedAt.localeCompare(b.appliedAt) || a.id - b.id);
    let approvedBefore = false;
    for (const r of sorted) {
      kinds.set(r.id, approvedBefore ? 'extension' : 'initial');
      if (r.status === 'APPROVED') approvedBefore = true;
    }
  }
  return kinds;
}

/** Every application in every status (the backend lists one status per call), oldest first. */
async function adminAll(): Promise<AdminRow[]> {
  const lists = await Promise.all(
    BACKEND_STATUSES.map((status) =>
      realApi('/admin/role-applications', z.array(BackendAdminApplication), { query: { status } }),
    ),
  );
  return lists.flat().sort((a, b) => a.appliedAt.localeCompare(b.appliedAt) || a.id - b.id);
}

function toApplication(
  a: Backend,
  userId: string,
  applicantName: string,
  kind: Kind = 'initial',
): RoleApplication {
  const { role, subtype } = roleToFrontend(a.role);
  const status = mapStatus(a.status);
  return {
    id: String(a.id),
    userId,
    applicantName,
    role,
    subtype,
    kind,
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
    const kinds = classifyKinds(rows, () => uid);
    return { items: rows.map((a) => toApplication(a, uid, '', kinds.get(a.id))) };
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

  /**
   * Admin queue. No status (the "All" tab) lists every status. `needs_info` does not exist in the backend,
   * so it is always empty and is not sent (the backend would answer 500 for an unknown status).
   * `kind` is derived with classifyKinds, since the backend does not store it.
   */
  async adminList(q: { role?: string; status?: string; kind?: string } = {}) {
    const empty = { items: [] as RoleApplication[], page: 1, pageSize: 0, total: 0 };
    const status = q.status?.toUpperCase();
    if (status && !(BACKEND_STATUSES as readonly string[]).includes(status)) return empty;
    // Every status is fetched even when one is asked for: the kind depends on the user's other applications.
    const rows = await adminAll();
    const kinds = classifyKinds(rows, (a) => String(a.user.id));
    let items = rows
      .filter((a) => !status || a.status === status)
      .map((a) => toApplication(a, String(a.user.id), a.user.username, kinds.get(a.id)));
    if (q.role) items = items.filter((a) => a.role === q.role);
    if (q.kind) items = items.filter((a) => a.kind === q.kind);
    return { items, page: 1, pageSize: items.length, total: items.length };
  },

  /** The backend has no single-application endpoint; look the id up across all statuses. */
  async adminGet(id: string) {
    const rows = await adminAll();
    const hit = rows.find((a) => String(a.id) === id);
    if (!hit)
      throw new ApiError('NOT_FOUND', 404, { bn: 'আবেদন পাওয়া যায়নি।', en: 'Application not found.' });
    const kinds = classifyKinds(rows, (a) => String(a.user.id));
    return toApplication(hit, String(hit.user.id), hit.user.username, kinds.get(hit.id));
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
