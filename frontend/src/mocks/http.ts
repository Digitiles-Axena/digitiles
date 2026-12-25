import { http, HttpResponse, delay } from 'msw';
import type { Product, ProductCard, Role } from '@/contracts';
import { TransitionError } from '@/domain/machine';
import { totalStock } from '@/domain/lots';
import { getDb } from './db';
import { parseSession, readCookie } from './session';
import { teamEmailFromUserId } from '@/lib/team-auth-shared';
import { realUser } from './real-user';

export const V = (p: string) => `*/v1${p}`;

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public bn: string,
    public en: string,
    public details?: Record<string, unknown>,
  ) {
    super(code);
  }
  get response() {
    return HttpResponse.json(
      { code: this.code, message: { bn: this.bn, en: this.en }, details: this.details },
      { status: this.status },
    );
  }
}
export const E = {
  unauth: () => new HttpError(401, 'UNAUTHENTICATED', 'অনুগ্রহ করে লগইন করুন।', 'Please sign in.'),
  expired: () =>
    new HttpError(
      401,
      'SESSION_EXPIRED',
      'সেশনের মেয়াদ শেষ। আবার লগইন করুন।',
      'Your session has expired. Please sign in again.',
    ),
  denied: () =>
    new HttpError(
      403,
      'PERMISSION_DENIED',
      'এই কাজের অনুমতি আপনার নেই।',
      'You do not have permission for this.',
    ),
  notFound: () => new HttpError(404, 'NOT_FOUND', 'খুঁজে পাওয়া যায়নি।', 'Not found.'),
  conflict: (bn: string, en: string, details?: Record<string, unknown>) =>
    new HttpError(409, 'CONFLICT', bn, en, details),
  validation: (bn: string, en: string, details?: Record<string, unknown>) =>
    new HttpError(422, 'VALIDATION', bn, en, details),
};

type Ctx = { request: Request; params: Record<string, string>; url: URL; body: Record<string, unknown> };
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

async function gate(url: URL): Promise<Response | null> {
  // Dev latency/failure simulation is browser-only; reading it on the server
  // seeded the whole mock DB on every cold Worker isolate (Error 1102).
  if (typeof window === 'undefined') return null;
  const { latencyMs, failureRate } = getDb().settings;
  if (typeof window !== 'undefined' && latencyMs > 0) await delay(latencyMs);
  const exempt = url.pathname.includes('/dev/') || url.pathname.endsWith('/auth/session');
  if (!exempt && failureRate > 0 && Math.random() < failureRate) {
    return new HttpError(500, 'SERVER_ERROR', 'সার্ভারে সমস্যা হয়েছে (সিমুলেটেড)।', 'Server error (simulated).')
      .response;
  }
  return null;
}

export const route = (method: Method, path: string, fn: (ctx: Ctx) => unknown) =>
  http[method](V(path), async ({ request, params }) => {
    const url = new URL(request.url);
    const g = await gate(url);
    if (g) return g;
    try {
      const body =
        method === 'get'
          ? {}
          : ((await request
              .clone()
              .json()
              .catch(() => ({}))) as Record<string, unknown>);
      const out = await fn({ request, params: params as Record<string, string>, url, body });
      return out instanceof Response ? out : HttpResponse.json(out as object);
    } catch (e) {
      if (e instanceof HttpError) return e.response;
      if (e instanceof TransitionError)
        return new HttpError(
          409,
          'INVALID_TRANSITION',
          'এই অবস্থায় এই পরিবর্তন সম্ভব নয়।',
          'That change is not allowed in this state.',
          { from: e.from, to: e.to },
        ).response;
      console.error('[mock api]', e);
      return new HttpError(500, 'SERVER_ERROR', 'সার্ভারে সমস্যা হয়েছে।', 'Something went wrong on the server.')
        .response;
    }
  });

export function currentUser(request: Request, { allowMfaPending = false } = {}) {
  const s = parseSession(readCookie(request));
  if (!s) {
    // Mixed mode: sign-in is on the real backend, so mock-only areas use a stand-in for the real user.
    const real = realUser();
    if (real) return real;
    throw E.unauth();
  }
  if (s.expiresAt < Date.now()) throw E.expired();
  if (s.mfaPending && !allowMfaPending) throw E.unauth();
  const teamEmail = teamEmailFromUserId(s.userId);
  const user = teamEmail
    ? {
          id: s.userId,
          name: s.name || teamEmail.split('@')[0],
          email: teamEmail,
          district: 'dhaka',
          status: 'active' as const,
          roles: [{ role: 'customer' as const, status: 'approved' as const }],
          defaultWorkspace: 'customer' as const,
          createdAt: new Date(0).toISOString(),
        password: '',
      }
    : getDb().users.find((u) => u.id === s.userId);
  if (!user) throw E.unauth();
  if (user.status === 'suspended') throw E.denied();
  return user;
}
export const optionalUser = (request: Request) => {
  try {
    return currentUser(request);
  } catch {
    return null;
  }
};

/** Re-checks role + approved status on every call: the server is the authority. */
export function requireRole(request: Request, role: Role) {
  const user = currentUser(request);
  const m = user.roles.find((r) => r.role === role);
  if (!m || m.status !== 'approved') throw E.denied();
  return { user, membership: m };
}
export function requirePartner(request: Request) {
  const { user, membership } = requireRole(request, 'partner');
  const partner = getDb().partners.find((p) => p.id === membership.profileId);
  if (!partner) throw E.denied();
  return { user, partner };
}
export function requirePro(request: Request) {
  const { user, membership } = requireRole(request, 'professional');
  const pro = getDb().professionals.find((p) => p.id === membership.profileId);
  if (!pro) throw E.denied();
  return { user, pro };
}

export function paginate<T>(items: T[], url: URL, defaultSize = 12) {
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') ?? defaultSize)));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: items.length };
}

/** Verified-only boundary: published listing AND approved partner. */
export function isPublic(p: Product) {
  if (p.status !== 'published') return false;
  const partner = getDb().partners.find((x) => x.id === p.partnerId);
  return partner?.verification === 'approved';
}

export function toCard(p: Product): ProductCard {
  const db = getDb();
  const v = p.variants[0];
  const partner = db.partners.find((x) => x.id === p.partnerId)!;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: db.brands.find((b) => b.id === p.brandId)?.name ?? '',
    categoryId: p.categoryId,
    size: v.size,
    pricePerBox: v.pricePerBox,
    vatRateBps: v.vatRateBps,
    unit: v.unit,
    coveragePerBoxSqft: v.coveragePerBoxSqft,
    inStock: p.variants.some((x) => totalStock(x.lots) > 0),
    sellerVerified: partner.verification === 'approved',
    sellerName: partner.name,
    swatch: p.swatch,
    rating: p.rating,
    visualizer: visualizerInfo?.(p) ?? null,
    look: { swatchIsReal: true, colour: p.colour || null, pattern: p.design || p.swatch.pattern },
  };
}

/**
 * Set by mocks/handlers/visualizer.ts. Registered instead of imported so this module does not import the
 * visualizer handlers (which import this module).
 */
let visualizerInfo: ((p: Product) => ProductCard['visualizer']) | null = null;
export const setVisualizerInfo = (fn: typeof visualizerInfo) => {
  visualizerInfo = fn;
};

export const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
export const num = (v: unknown, d = 0) =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
      ? Number(v)
      : d;
