import type {
  Brand,
  Category,
  MembershipStatus,
  Partner,
  Product,
  ProductCard,
  ProductDetail,
  RoleMembership,
  Session,
  Swatch,
  VisualizerAsset,
  VisualizerInfo,
  Workspace,
} from '@/contracts';
import { resolveLanding } from '@/domain/access';
import type {
  BackendCategory,
  BackendProduct,
  BackendRole,
  BackendUser,
  BackendVisualizerAsset,
  BackendVisualizerInfo,
} from './schemas';
import { tokenExpiry } from './token';

// ── money: backend decimal taka <-> frontend integer paisa
export const toPaisa = (taka: number) => Math.round(taka * 100);
export const toTaka = (paisa: number) => Math.round(paisa) / 100;

const text = (s: string) => ({ bn: s, en: s });

// ── deterministic placeholder swatch (the backend has no colour data)
const PALETTE: Array<[string, string]> = [
  ['#E6E2DA', '#B9B2A6'],
  ['#DCE6EA', '#9FB5BF'],
  ['#E9DFD2', '#C2A885'],
  ['#D9DEDC', '#8E9A96'],
  ['#EADCD6', '#C09A8C'],
];
const PATTERNS: Swatch['pattern'][] = ['plain', 'marble', 'stone', 'concrete', 'ceramic', 'terrazzo'];
export const swatchFor = (id: number): Swatch => {
  const [base, accent] = PALETTE[id % PALETTE.length]!;
  return { base, accent, pattern: PATTERNS[id % PATTERNS.length]! };
};

// ── roles
const ROLE_ORDER: Workspace[] = ['admin', 'partner', 'professional', 'customer'];

export function mapRoles(backendRoles: string[]): RoleMembership[] {
  const out = new Map<Workspace, RoleMembership>();
  for (const r of backendRoles as BackendRole[]) {
    const status: MembershipStatus = 'approved'; // the backend only lists APPROVED roles
    if (r === 'CUSTOMER') out.set('customer', { role: 'customer', status });
    else if (r === 'PARTNER') out.set('partner', { role: 'partner', status, subtype: 'dealer' });
    else if (r === 'LOGISTICS' && !out.has('partner'))
      out.set('partner', { role: 'partner', status, subtype: 'transport' });
    else if (r === 'PROFESSIONAL') out.set('professional', { role: 'professional', status });
    else if (r === 'ADMIN') out.set('admin', { role: 'admin', status });
  }
  return ROLE_ORDER.flatMap((w) => (out.has(w) ? [out.get(w)!] : []));
}

/** Frontend role -> backend role name used by POST /role-applications. */
export function toBackendRole(
  role: string,
  subtype?: string,
): 'PARTNER' | 'PROFESSIONAL' | 'LOGISTICS' | null {
  if (role === 'professional') return 'PROFESSIONAL';
  if (role === 'partner') return subtype === 'transport' ? 'LOGISTICS' : 'PARTNER';
  return null;
}

export function mapStatus(s: 'PENDING' | 'APPROVED' | 'REJECTED'): MembershipStatus {
  return s === 'APPROVED' ? 'approved' : s === 'REJECTED' ? 'rejected' : 'pending';
}

export function mapSession(user: BackendUser, token: string): { session: Session; redirectTo: string } {
  const roles = mapRoles(user.roles);
  const exp = tokenExpiry(token);
  const session: Session = {
    user: { id: String(user.id), name: user.username, email: user.email },
    roles,
    workspaces: roles.filter((r) => r.status === 'approved').map((r) => r.role),
    defaultWorkspace: null,
    expiresAt: new Date(exp ?? Date.now() + 7 * 86_400_000).toISOString(),
    mfaPending: false,
    admin: user.admin,
  };
  return { session, redirectTo: resolveLanding(roles, null) };
}

// ── catalog
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function groupFor(name: string): Category['group'] {
  const n = name.toLowerCase();
  if (n.includes('sanitary')) return 'sanitary';
  if (n.includes('adhesive') || n.includes('grout')) return 'adhesive';
  if (n.includes('cement')) return 'cement';
  if (n.includes('panel')) return 'panel';
  if (n.includes('clad')) return 'cladding';
  if (n.includes('tile')) return 'tiles';
  return 'accessory';
}

export function mapCategory(c: BackendCategory): Category {
  return {
    id: String(c.id),
    slug: slugify(c.name),
    name: text(c.name),
    group: groupFor(c.name),
    swatch: swatchFor(c.id),
  };
}

/** Accepts a frontend slug or id and returns the backend category NAME (the backend filters by name). */
export function categoryNameFor(value: string, cats: BackendCategory[]): string | undefined {
  return cats.find((c) => slugify(c.name) === value || String(c.id) === value || c.name === value)?.name;
}

const cheapest = (p: BackendProduct) => [...p.listings].sort((a, b) => a.pricePerBox - b.pricePerBox)[0];

export function mapProductCard(p: BackendProduct): ProductCard {
  const best = cheapest(p);
  return {
    id: String(p.id),
    slug: String(p.id),
    name: text(p.name),
    brand: p.brand ?? '',
    categoryId: String(p.categoryId),
    size: p.size ?? '',
    // 0 means "no dealer has priced this yet": the UI shows a "no price" state instead of ৳0.
    pricePerBox: p.lowestPrice != null ? toPaisa(p.lowestPrice) : 0,
    vatRateBps: 0,
    unit: 'box',
    coveragePerBoxSqft: p.sqftPerBox ?? 0,
    inStock: p.listings.some((l) => l.availability === 'IN_STOCK'),
    sellerVerified: !!best, // only approved PARTNERs can list
    sellerName: best?.partner.username ?? '',
    swatch: swatchFor(p.id),
    rating: 0,
    visualizer: p.visualizer ? mapVisualizerInfo(p.visualizer) : null,
    look: { swatchIsReal: false, colour: p.colour ?? null, pattern: p.pattern ?? null },
  };
}

// ── visualizer
export function mapVisualizerInfo(v: BackendVisualizerInfo): VisualizerInfo | null {
  // A product without surfaces or faces is not visualizer-ready, whatever the server says.
  if (v.surfaces.length === 0 || v.faces.length === 0) return null;
  return { ...v, assetId: String(v.assetId), surfaces: v.surfaces as VisualizerInfo['surfaces'] };
}

export function mapVisualizerAsset(a: BackendVisualizerAsset): VisualizerAsset {
  return {
    id: String(a.id),
    productId: String(a.productId),
    product: a.product ? { name: a.product.name, brand: a.product.brand, size: a.product.size } : null,
    status: a.status.toLowerCase() as VisualizerAsset['status'],
    source: a.source.toLowerCase() as VisualizerAsset['source'],
    sourceRef: a.sourceRef,
    widthMm: a.widthMm,
    lengthMm: a.lengthMm,
    surfaces: a.surfaces,
    finish: a.finish,
    allowRotation: a.allowRotation,
    // Without R2_PUBLIC_BASE_URL the server sends url: null; such faces cannot be shown.
    faces: a.faces.flatMap((f) => (f.url ? [{ ...f, url: f.url }] : [])),
    uploaderName: a.uploader?.username ?? null,
    reviewNote: a.reviewNote,
    reviewedAt: a.reviewedAt,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

export const mapBrand = (name: string): Brand => ({ id: name, name, origin: '', verified: false });

function stubPartner(id: number, username: string): Partner {
  return {
    id: String(id),
    slug: String(id),
    name: username,
    type: 'dealer',
    verification: 'approved',
    district: '',
    area: '',
    about: text(''),
    rating: 0,
    reviewCount: 0,
    branches: [],
    brands: [],
    coverageDistricts: [],
    contact: null,
    swatch: swatchFor(id),
    joinedAt: new Date(0).toISOString(),
  };
}

export function mapProductDetail(
  p: BackendProduct,
  category: Category,
  related: ProductCard[],
): ProductDetail {
  const best = cheapest(p);
  const price = p.lowestPrice != null ? toPaisa(p.lowestPrice) : 0;
  const product: Product = {
    id: String(p.id),
    slug: String(p.id),
    name: text(p.name),
    description: text(p.description ?? ''),
    categoryId: String(p.categoryId),
    brandId: p.brand ?? '',
    partnerId: best ? String(best.partner.id) : '',
    status: 'published',
    spaces: [],
    type: '',
    colour: '',
    design: '',
    specs: { origin: '', usage: text(''), antiSkid: false },
    variants: [
      {
        id: `v-${p.id}`,
        sku: p.sku ?? `P${p.id}`,
        size: p.size ?? '',
        finish: p.finish ?? '',
        pricePerBox: price,
        vatRateBps: 0,
        piecesPerBox: 1,
        coveragePerBoxSqft: p.sqftPerBox ?? 1,
        weightPerBoxKg: 1,
        unit: 'box',
        lots: [], // the backend tracks availability per dealer listing, not lots
      },
    ],
    swatch: swatchFor(p.id),
    rating: 0,
    trending: 0,
    createdAt: p.createdAt ?? new Date(0).toISOString(),
  };
  return {
    product,
    brand: mapBrand(p.brand ?? ''),
    category,
    partner: best ? stubPartner(best.partner.id, best.partner.username) : stubPartner(0, ''),
    related,
    card: mapProductCard(p),
    offers: [...p.listings]
      .sort((a, b) => a.pricePerBox - b.pricePerBox)
      .map((l) => ({
        partnerId: String(l.partner.id),
        partnerName: l.partner.username,
        pricePerBox: toPaisa(l.pricePerBox),
        verified: true,
      })),
  };
}
