import type {
  Address,
  DesignCamera,
  DesignMode,
  DesignRoom,
  DesignSurface,
  Booking,
  CartItem,
  CommercialSnapshot,
  Order,
  Product,
  Project,
  Quotation,
  Rfq,
  RoleApplication,
  SavedItem,
  SkuDemand,
  User,
  AuditEntry,
  Lead,
  HomepageConfig,
  SystemConfig,
  Post,
  Partner,
  Professional,
  Category,
  Brand,
  Review,
  AssetSource,
  AssetStatus,
  Surface,
} from '@/contracts';
import { categories, brands, products, partners, professionals, reviews } from './fixtures/catalog';
import { users, notifications } from './fixtures/people';
import { rfqs, quotations, orders } from './fixtures/commerce';
import { bookings, projects } from './fixtures/services';
import {
  roleApplications,
  audit,
  leads,
  homepage,
  systemConfig,
  subAdmins,
  permissionPolicies,
  posts,
} from './fixtures/admin';
import { rng, daysAgo } from './fixtures/time';
import { demoStore } from '@/lib/storage';
import { mockFiles } from './files';

type StoredNotification = (typeof notifications)[number];

/** A visualizer texture in the mock database (mirrors the backend's visualizer_assets + visualizer_faces). */
export interface VizAssetRecord {
  id: string;
  productId: string;
  status: AssetStatus;
  source: AssetSource;
  sourceRef: string | null;
  widthMm: number;
  lengthMm: number;
  surfaces: Surface[];
  finish: string | null;
  allowRotation: boolean;
  faces: { index: number; key: string; width: number; height: number }[];
  uploadedBy: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A saved design as the mock stores it (the backend's columns: images by key, share token, owner). */
export interface DesignRecord {
  id: string;
  userId: string;
  title: string;
  mode: DesignMode;
  roomType: DesignRoom['type'];
  room: DesignRoom;
  camera: DesignCamera | null;
  surfaces: DesignSurface[];
  photo: { key: string; width: number; height: number } | null;
  thumbKey: string;
  shareToken: string | null;
  sharedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** An anonymous visualizer event (the backend's visualizer_events row): no user, a random session id. */
export interface VizEventRecord {
  type: 'TRY' | 'SAVE' | 'SHARE' | 'RFQ' | 'CART';
  productId: string | null;
  sessionHash: string;
  createdAt: string;
}

/**
 * Demo visualizer activity over the last four weeks, so the admin and partner statistics are not empty in the
 * demo. Deterministic; floor and wall tiles only.
 */
function seedVizEvents(prods: Product[]): VizEventRecord[] {
  const tiles = prods.filter((p) => p.categoryId === 'c-floor' || p.categoryId === 'c-wall');
  if (tiles.length === 0) return [];
  const r = rng(808);
  const out: VizEventRecord[] = [];
  for (let s = 0; s < 36; s++) {
    const session = `demo-session-${String(s).padStart(4, '0')}`;
    const createdAt = daysAgo(Math.floor(r() * 28), 9 + Math.floor(r() * 10));
    const tried = new Set<string>();
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) tried.add(tiles[Math.floor(r() * tiles.length)]!.id);
    for (const productId of tried) {
      out.push({ type: 'TRY', productId, sessionHash: session, createdAt });
      if (r() < 0.4) out.push({ type: 'SAVE', productId, sessionHash: session, createdAt });
      if (r() < 0.12) out.push({ type: 'SHARE', productId, sessionHash: session, createdAt });
      if (r() < 0.15) out.push({ type: 'RFQ', productId, sessionHash: session, createdAt });
      if (r() < 0.08) out.push({ type: 'CART', productId, sessionHash: session, createdAt });
    }
  }
  return out;
}

export interface DevSettings {
  latencyMs: number;
  failureRate: number;
}

export interface DB {
  version: 1;
  users: (User & { password: string })[];
  categories: Category[];
  brands: Brand[];
  products: Product[];
  partners: Partner[];
  professionals: Professional[];
  reviews: Review[];
  rfqs: Rfq[];
  quotations: Quotation[];
  snapshots: CommercialSnapshot[];
  orders: Order[];
  bookings: Booking[];
  projects: Project[];
  roleApplications: RoleApplication[];
  audit: AuditEntry[];
  leads: Lead[];
  homepage: HomepageConfig;
  systemConfig: SystemConfig;
  subAdmins: typeof subAdmins;
  policies: typeof permissionPolicies;
  posts: Post[];
  notifications: (StoredNotification & { userId: string })[];
  saved: Record<string, SavedItem[]>;
  carts: Record<string, CartItem[]>;
  addresses: Record<string, Address[]>;
  /** Saved visualizer designs. Their images live in IndexedDB (mocks/files.ts). */
  designs: DesignRecord[];
  /** Visualizer textures. Image files live in IndexedDB (mocks/files.ts). */
  vizAssets: VizAssetRecord[];
  /** Anonymous visualizer analytics events. */
  vizEvents: VizEventRecord[];
  /** rfqIds a partner has opened (inbox "review" chip) */
  partnerViews: Record<string, string[]>;
  pendingOtp: Record<string, string>;
  idempotency: Record<string, unknown>;
  demand: Record<string, SkuDemand[]>;
  settings: DevSettings;
  seq: number;
}

function buildDemand(partnerId: string, prods: Product[]): SkuDemand[] {
  const out: SkuDemand[] = [];
  prods
    .filter((p) => p.partnerId === partnerId && p.status === 'published')
    .forEach((p, pi) => {
      p.variants.forEach((v, vi) => {
        const r = rng(pi * 31 + vi * 7 + partnerId.length);
        const base = 0.5 + r() * 4;
        const trend = (r() - 0.3) * 0.03;
        const daily = Array.from({ length: 90 }, (_, d) =>
          Math.max(0, Math.round(base * (1 + trend * d) + (r() - 0.5) * base * 1.6)),
        );
        const stock = v.lots.reduce((s, l) => s + l.boxes - (l.reserved ?? 0), 0);
        out.push({
          variantId: v.id,
          sku: v.sku,
          name: p.name.en,
          stockBoxes: stock,
          leadTimeDays: 7 + Math.round(r() * 14),
          daily,
        });
      });
    });
  return out;
}

export function createSeed(): DB {
  const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
  const prods = clone(products);
  const ords = clone(orders);
  // Reserve lot boxes for live orders so stock reflects commitments.
  for (const o of ords) {
    if (['cancelled', 'refunded'].includes(o.status)) continue;
    for (const it of o.items) {
      const v = prods.flatMap((p) => p.variants).find((x) => x.id === it.variantId);
      const lot = v?.lots.find((l) => l.lotNo === it.lotNo);
      if (lot && lot.boxes - lot.reserved >= it.boxes) lot.reserved += it.boxes;
    }
  }
  const snapshots: CommercialSnapshot[] = ords
    .filter((o) => o.quotationId)
    .map((o) => ({
      id: o.snapshotId!,
      quotationId: o.quotationId!,
      quotationVersion: 1,
      orderId: o.id,
      parties: { customerId: o.customerId, partnerId: o.partnerId },
      lines: o.items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        description: i.name.en,
        boxes: i.boxes,
        unitPrice: i.unitPrice,
      })),
      totals: o.totals,
      terms: { warranty: 'Manufacturing defects — 1 year', payment: 'Cash on delivery or bank transfer' },
      lot: {
        lotNo: o.items[0].lotNo,
        shadeCode: o.items[0].shadeCode,
        caliber: o.items[0].caliber,
        availableBoxes: o.items[0].boxes,
      },
      createdAt: o.createdAt,
      hash: `seed${o.id.replace(/\D/g, '')}a1b2c3d4`,
    }));
  return {
    version: 1,
    users: clone(users),
    categories: clone(categories),
    brands: clone(brands),
    products: prods,
    partners: clone(partners),
    professionals: clone(professionals),
    reviews: clone(reviews),
    rfqs: clone(rfqs),
    quotations: clone(quotations),
    snapshots,
    orders: ords,
    bookings: clone(bookings),
    projects: clone(projects),
    roleApplications: clone(roleApplications),
    audit: clone(audit),
    leads: clone(leads),
    homepage: clone(homepage),
    systemConfig: clone(systemConfig),
    subAdmins: clone(subAdmins),
    policies: clone(permissionPolicies),
    posts: clone(posts),
    notifications: clone(notifications) as DB['notifications'],
    saved: {
      'u-customer': [
        {
          id: 'sv-1',
          kind: 'product',
          refId: 'pr-statuario',
          title: { bn: 'স্ট্যাচুয়ারিও মার্বেল লুক', en: 'Statuario Marble Look' },
          swatch: prods.find((p) => p.id === 'pr-statuario')!.swatch,
          href: '/marketplace/rak-statuario-marble-800',
          createdAt: daysAgo(5),
        },
        {
          id: 'sv-2',
          kind: 'product',
          refId: 'pr-woodgrain',
          title: { bn: 'ন্যাচারাল উড গ্রেইন', en: 'Natural Wood Grain' },
          swatch: prods.find((p) => p.id === 'pr-woodgrain')!.swatch,
          href: '/marketplace/dbl-natural-wood-grain',
          createdAt: daysAgo(4),
        },
        {
          id: 'sv-3',
          kind: 'inspiration',
          refId: 'insp-2',
          title: { bn: 'স্ক্যান্ডিনেভিয়ান বাথরুম', en: 'Scandinavian bathroom' },
          swatch: { base: '#F3F2EE', accent: '#A7B89E', pattern: 'ceramic' },
          href: '/inspiration',
          createdAt: daysAgo(2),
        },
      ],
    },
    carts: {
      'u-customer': [
        { productId: 'pr-alpine', variantId: 'RAK-AW-6060-v', boxes: 10 },
        { productId: 'pr-adhesive', variantId: 'BDS-TA-v', boxes: 4 },
        { productId: 'pr-greymortar', variantId: 'BDS-GPM-v', boxes: 25 },
      ],
    },
    addresses: {
      'u-customer': [
        {
          id: 'ad-1',
          label: 'বাসা',
          recipient: 'Nusrat Jahan',
          phone: '01711000001',
          district: 'dhaka',
          area: 'Mohammadpur',
          line: 'House 12, Road 4, Block C',
        },
      ],
    },
    designs: [],
    vizAssets: [],
    vizEvents: seedVizEvents(prods),
    partnerViews: { 'pa-gulshan': ['rfq-2049'] },
    pendingOtp: {},
    idempotency: {},
    demand: Object.fromEntries(clone(partners).map((p) => [p.id, buildDemand(p.id, prods)])),
    settings: { latencyMs: 250, failureRate: 0 },
    seq: 1000,
  };
}

let db: DB | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function getDb(): DB {
  if (db) return db;
  const raw = demoStore.load();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === 1) {
        db = parsed;
        // Fields added after a demo database was saved.
        db.vizAssets ??= [];
        db.pendingOtp ??= {};
        db.subAdmins ??= [];
        db.policies ??= [];
        db.designs ??= [];
        db.vizEvents ??= seedVizEvents(db.products);
        // Partners added to the fixtures later (e.g. curated catalogue vendors) join saved demo data.
        for (const p of partners)
          if (!db.partners.some((x) => x.id === p.id)) db.partners.push(JSON.parse(JSON.stringify(p)));
        // Judge Demo accounts join (and refresh in) saved demo data, so a browser that visited
        // before they existed can still sign in with them.
        for (const u of users.filter((x) => x.id.startsWith('u-judge-'))) {
          const i = db.users.findIndex((x) => x.id === u.id);
          const copy = JSON.parse(JSON.stringify(u));
          if (i >= 0) db.users[i] = copy;
          else db.users.push(copy);
        }
        return db;
      }
    } catch {
      /* corrupt → reseed */
    }
  }
  db = createSeed();
  return db;
}

/** Call after every mutation. Browser: debounced persistence. Server: memory only. */
function flush() {
  if (!saveTimer || !db) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  demoStore.save(JSON.stringify(db));
}
let flushOnHide = false;

export function commit() {
  if (typeof window === 'undefined' || !db) return;
  // A change made just before leaving the page (e.g. opening a new share link) must not be lost.
  if (!flushOnHide) {
    flushOnHide = true;
    window.addEventListener('pagehide', flush);
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 50);
}

export function resetDb() {
  db = createSeed();
  demoStore.clear();
  void mockFiles.clear();
  commit();
  return db;
}

export const nextId = (prefix: string) => {
  const d = getDb();
  d.seq += 1;
  return `${prefix}-${d.seq}`;
};

export function writeAudit(e: Omit<AuditEntry, 'id' | 'at'>) {
  const d = getDb();
  d.audit.unshift({ ...e, id: nextId('au'), at: new Date().toISOString() });
}

export function notify(
  userId: string,
  kind: StoredNotification['kind'],
  title: { bn: string; en: string },
  body: { bn: string; en: string },
  href?: string,
) {
  getDb().notifications.unshift({
    id: nextId('n'),
    userId,
    kind,
    title,
    body,
    at: new Date().toISOString(),
    read: false,
    href,
  } as DB['notifications'][number]);
}
