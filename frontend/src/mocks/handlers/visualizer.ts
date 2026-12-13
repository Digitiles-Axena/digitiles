import { http, HttpResponse } from 'msw';
import {
  RecommendInput,
  type AssetInput,
  type Product,
  type Surface,
  type VisualizerAsset,
  type VisualizerInfo,
} from '@/contracts';
import { rulesRecommend, type RecommendCandidate } from '@/domain/recommend';
import { API_BASE } from '@/services/http';
import {
  aspectMatches,
  FACE_TYPES,
  isValidMm,
  MAX_FACE_BYTES,
  MAX_FACES,
  sameSize,
  suggestedSize,
  SURFACES,
} from '@/domain/visualizer-assets';
import { commit, getDb, type VizAssetRecord, type VizEventRecord } from '../db';
import { mockFiles } from '../files';
import { DESIGN_IMAGE_TYPES, MAX_DESIGN_IMAGE_BYTES, designKeyPrefix } from './designs';
import {
  E,
  HttpError,
  V,
  currentUser,
  requirePartner,
  requireRole,
  route,
  isPublic,
  setVisualizerInfo,
  str,
  toCard,
} from '../http';

/** Mock of the backend's visualizer endpoints, with the same rules (backend/src/services/visualizer.js). */

const FILES = '/visualizer/files/';
const fileUrl = (key: string) => `${API_BASE}/v1${FILES}${key}`;
const now = () => new Date().toISOString();
const SOURCES = ['catalogue_crop', 'manufacturer', 'photo'] as const;

const bad = (bn: string, en: string) => E.validation(bn, en);

function product(id: string): Product {
  const p = getDb().products.find((x) => x.id === id);
  if (!p) throw E.notFound();
  return p;
}

/** The mock catalogue has no numeric size columns: the variant's size text stands in for them. */
const productSize = (p: Product) => suggestedSize(p.variants[0]?.size);

function toAsset(a: VizAssetRecord): VisualizerAsset {
  const db = getDb();
  const p = db.products.find((x) => x.id === a.productId);
  return {
    id: a.id,
    productId: a.productId,
    product: p
      ? {
          name: p.name.en,
          brand: db.brands.find((b) => b.id === p.brandId)?.name ?? null,
          size: p.variants[0]?.size ?? null,
        }
      : null,
    status: a.status,
    source: a.source,
    sourceRef: a.sourceRef,
    widthMm: a.widthMm,
    lengthMm: a.lengthMm,
    surfaces: a.surfaces,
    finish: a.finish,
    allowRotation: a.allowRotation,
    faces: a.faces.map((f) => ({ ...f, url: fileUrl(f.key) })),
    uploaderName: db.users.find((u) => u.id === a.uploadedBy)?.name ?? null,
    reviewNote: a.reviewNote,
    reviewedAt: a.reviewedAt,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

/** Visualizer info for a product card: the newest approved texture, or null. */
export function mockVisualizerInfo(p: Product): VisualizerInfo | null {
  const a = getDb()
    .vizAssets.filter((x) => x.productId === p.id && x.status === 'approved' && x.faces.length > 0)
    .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))[0];
  if (!a) return null;
  const size = productSize(p) ?? { widthMm: a.widthMm, lengthMm: a.lengthMm };
  return {
    assetId: a.id,
    ...size,
    thicknessMm: p.specs.thicknessMm ?? null,
    surfaces: a.surfaces,
    finish: a.finish ?? p.variants[0]?.finish ?? null,
    roughness: null,
    allowRotation: a.allowRotation,
    faces: a.faces.map((f) => ({ url: fileUrl(f.key), width: f.width, height: f.height })),
  };
}

type Parsed = { data: Partial<Omit<VizAssetRecord, 'faces'>>; faces?: VizAssetRecord['faces'] };

async function parseBody(
  b: Record<string, unknown>,
  ctx: { productId: string; userId: string; isAdmin: boolean; partial?: boolean; current?: VizAssetRecord },
): Promise<Parsed> {
  const { partial = false, current } = ctx;
  const data: Parsed['data'] = {};
  if (b.source !== undefined || !partial) {
    if (!SOURCES.includes(b.source as (typeof SOURCES)[number]))
      throw bad('উৎস বেছে নিন।', 'Choose a source.');
    data.source = b.source as VizAssetRecord['source'];
  }
  if (b.sourceRef !== undefined) data.sourceRef = str(b.sourceRef).trim().slice(0, 200) || null;
  for (const f of ['widthMm', 'lengthMm'] as const) {
    if (b[f] !== undefined || !partial) {
      const n = Number(b[f]);
      if (!isValidMm(n)) throw bad('মাপ ৫০ থেকে ৩০০০ মিমি হতে হবে।', 'Size must be 50 to 3000 mm.');
      data[f] = n;
    }
  }
  if (b.surfaces !== undefined || !partial) {
    const s = Array.isArray(b.surfaces) ? [...new Set(b.surfaces as string[])] : [];
    if (s.length === 0 || !s.every((x) => SURFACES.includes(x as Surface)))
      throw bad('মেঝে বা দেয়াল বেছে নিন।', 'Choose floor and/or wall.');
    data.surfaces = s as Surface[];
  }
  if (b.finish !== undefined) data.finish = str(b.finish).trim().slice(0, 60) || null;
  if (b.allowRotation !== undefined) data.allowRotation = b.allowRotation === true;

  const widthMm = data.widthMm ?? current?.widthMm ?? 0;
  const lengthMm = data.lengthMm ?? current?.lengthMm ?? 0;
  let faces: Parsed['faces'];
  if (b.faces !== undefined || !partial) {
    const list = Array.isArray(b.faces) ? (b.faces as AssetInput['faces']) : [];
    if (list.length === 0 || list.length > MAX_FACES)
      throw bad('১ থেকে ৮টি ছবি দিন।', `Add 1 to ${MAX_FACES} images.`);
    const prefix = `textures/${ctx.productId}/${ctx.isAdmin ? '' : `${ctx.userId}-`}`;
    faces = [];
    for (const [index, f] of list.entries()) {
      if (typeof f.key !== 'string' || !f.key.startsWith(prefix))
        throw bad('ছবিটি এই পণ্যের আপলোড নয়।', 'An image is not an upload for this product.');
      if (!aspectMatches(f, widthMm, lengthMm))
        throw bad(
          `ছবি ${index + 1}-এর অনুপাত ${widthMm} x ${lengthMm} মিমি টাইলসের সাথে মেলে না।`,
          `Image ${index + 1} proportions do not match a ${widthMm} x ${lengthMm} mm tile.`,
        );
      if (!(await mockFiles.get(f.key)))
        throw bad(
          `ছবি ${index + 1} আপলোড হয়নি। আবার আপলোড করুন।`,
          `Image ${index + 1} was not uploaded. Upload it again.`,
        );
      faces.push({ index, key: f.key, width: f.width, height: f.height });
    }
  } else if (current && (data.widthMm !== undefined || data.lengthMm !== undefined)) {
    if (!current.faces.every((f) => aspectMatches(f, widthMm, lengthMm)))
      throw bad('বর্তমান ছবিগুলো নতুন মাপের সাথে মেলে না।', 'The current images do not match the new size.');
  }
  return { data, faces };
}

function sizeConflict(p: Product, a: { widthMm: number; lengthMm: number }) {
  const s = productSize(p);
  if (!s || sameSize(s, a)) return;
  throw E.conflict(
    `টেক্সচারটি ${a.widthMm} x ${a.lengthMm} মিমি টাইলসের, কিন্তু পণ্যটি ${s.widthMm} x ${s.lengthMm} মিমি।`,
    `This texture is for a ${a.widthMm} x ${a.lengthMm} mm tile, but the product is ${s.widthMm} x ${s.lengthMm} mm.`,
  );
}

function newRecord(productId: string, userId: string, parsed: Parsed): VizAssetRecord {
  const db = getDb();
  db.seq += 1;
  return {
    id: `va-${db.seq}`,
    productId,
    status: 'pending',
    source: parsed.data.source!,
    sourceRef: parsed.data.sourceRef ?? null,
    widthMm: parsed.data.widthMm!,
    lengthMm: parsed.data.lengthMm!,
    surfaces: parsed.data.surfaces!,
    finish: parsed.data.finish ?? null,
    allowRotation: parsed.data.allowRotation ?? true,
    faces: parsed.faces!,
    uploadedBy: userId,
    reviewNote: null,
    reviewedAt: null,
    createdAt: now(),
    updatedAt: now(),
  };
}

const findAsset = (id: string) => getDb().vizAssets.find((a) => a.id === id);

setVisualizerInfo(mockVisualizerInfo);

/** Demo style tags: the mock catalogue has none, so they follow the product's design. Real ones are set by admins. */
const DEMO_STYLES: Record<string, string[]> = {
  plain: ['minimalist', 'modern'],
  marble: ['luxury', 'classic'],
  wood: ['classic', 'contemporary'],
  concrete: ['industrial', 'modern'],
  stone: ['classic', 'contemporary'],
  terrazzo: ['contemporary'],
};
const TILE_SURFACES: Record<string, Surface[]> = { 'c-floor': ['floor'], 'c-wall': ['wall'] };

/** Tile suggestions: the demo has no AI, so it always answers with the backend's ranked rules. */
function mockCandidates(): RecommendCandidate[] {
  const db = getDb();
  return db.products.flatMap((p) => {
    const kind = TILE_SURFACES[p.categoryId];
    if (!kind || !isPublic(p)) return [];
    const card = toCard(p);
    if (!card.visualizer && !productSize(p)) return [];
    return [
      {
        id: p.id,
        text: [p.name.en, p.name.bn, card.brand, p.colour, p.design, p.variants[0]?.finish]
          .join(' ')
          .toLowerCase(),
        styleTags: DEMO_STYLES[p.design] ?? [],
        surfaces: card.visualizer?.surfaces ?? kind,
        pricePerBox: card.pricePerBox || null,
        sqftPerBox: card.coveragePerBoxSqft || null,
        inStock: card.inStock,
        texture: !!card.visualizer,
      },
    ];
  });
}

/* ---------- Analytics (backend/src/services/vizEvents.js) ---------- */

const EVENT_TYPES = ['TRY', 'SAVE', 'SHARE', 'RFQ', 'CART'] as const;
const DAY_MS = 86_400_000;

function parseEvents(body: Record<string, unknown>): Omit<VizEventRecord, 'createdAt'>[] {
  const sessionHash = str(body.sessionHash);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(sessionHash)) throw bad('সেশন সঠিক নয়।', 'sessionHash is not valid.');
  const list = body.events;
  if (!Array.isArray(list) || list.length === 0 || list.length > 50)
    throw bad('ইভেন্ট ১ থেকে ৫০টি।', 'events must be a list of 1 to 50.');
  const db = getDb();
  const seen = new Set<string>();
  const out: Omit<VizEventRecord, 'createdAt'>[] = [];
  for (const e of list as { type?: unknown; productId?: unknown }[]) {
    const type = str(e?.type).toUpperCase() as VizEventRecord['type'];
    if (!EVENT_TYPES.includes(type)) throw bad('ইভেন্টের ধরন সঠিক নয়।', 'The event type is not valid.');
    const id = e.productId === null || e.productId === undefined ? null : String(e.productId);
    const productId = id && db.products.some((p) => p.id === id) ? id : null;
    const key = `${type}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ type, productId, sessionHash });
  }
  return out;
}

function statsRange(url: URL): { from: Date; to: Date } {
  const day = (v: string | null) => {
    if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
    const d = new Date(`${v}T00:00:00.000Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d;
  };
  const toParam = url.searchParams.get('to');
  const fromParam = url.searchParams.get('from');
  const toDay = toParam === null ? null : day(toParam);
  const fromDay = fromParam === null ? null : day(fromParam);
  if ((toParam !== null && !toDay) || (fromParam !== null && !fromDay))
    throw bad('তারিখ YYYY-MM-DD আকারে দিন।', 'Dates must be YYYY-MM-DD.');
  const to = toDay ? new Date(toDay.getTime() + DAY_MS - 1) : new Date();
  const from =
    fromDay ?? new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()) - 29 * DAY_MS);
  if (from > to || to.getTime() - from.getTime() > 366 * DAY_MS)
    throw bad('সময়সীমা সঠিক নয়।', 'The date range is not valid.');
  return { from, to };
}

function mockStats(range: { from: Date; to: Date }, productIds: string[] | null) {
  const db = getDb();
  const types = productIds ? (['TRY', 'SAVE', 'RFQ', 'CART'] as const) : EVENT_TYPES;
  const events = db.vizEvents.filter((e) => {
    const t = new Date(e.createdAt);
    return (
      t >= range.from &&
      t <= range.to &&
      (types as readonly string[]).includes(e.type) &&
      (!productIds || (e.productId !== null && productIds.includes(e.productId)))
    );
  });
  const empty = () => Object.fromEntries(types.map((t) => [t.toLowerCase(), 0])) as Record<string, number>;
  const totals = empty();
  const per = new Map<string, Record<string, number>>();
  for (const e of events) {
    const k = e.type.toLowerCase();
    totals[k]! += 1;
    if (!e.productId) continue;
    if (!per.has(e.productId)) per.set(e.productId, empty());
    per.get(e.productId)![k]! += 1;
  }
  const products = [...per.entries()]
    .sort(([a, x], [b, y]) => y.try! - x.try! || y.rfq! + y.cart! - (x.rfq! + x.cart!) || a.localeCompare(b))
    .slice(0, 20)
    .map(([id, counts]) => {
      const p = db.products.find((x) => x.id === id);
      return {
        productId: id,
        name: p?.name.en ?? null,
        brand: (p && db.brands.find((b) => b.id === p.brandId)?.name) ?? null,
        ...counts,
      };
    });
  const sessions = new Set(events.map((e) => e.sessionHash));
  const converting = new Set(
    events.filter((e) => e.type === 'RFQ' || e.type === 'CART').map((e) => e.sessionHash),
  );
  return {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    totals,
    products,
    sessions: sessions.size,
    convertingSessions: converting.size,
  };
}

export const visualizerHandlers = [
  route('post', '/visualizer/events', ({ body }) => {
    const events = parseEvents(body);
    const createdAt = now();
    getDb().vizEvents.push(...events.map((e) => ({ ...e, createdAt })));
    commit();
    return new HttpResponse(null, { status: 204 });
  }),
  route('get', '/admin/visualizer/stats', ({ request, url }) => {
    requireRole(request, 'admin');
    const db = getDb();
    return {
      ...mockStats(statsRange(url), null),
      catalogue: {
        readyProducts: db.products.filter((p) => mockVisualizerInfo(p)).length,
        pendingAssets: db.vizAssets.filter((a) => a.status === 'pending').length,
      },
    };
  }),
  route('get', '/partner/analytics/visualizer', ({ request, url }) => {
    const { partner } = requirePartner(request);
    const productIds = getDb()
      .products.filter((p) => p.partnerId === partner.id)
      .map((p) => p.id);
    const { sessions: _s, convertingSessions: _c, ...stats } = mockStats(statsRange(url), productIds);
    return { ...stats, listedProducts: productIds.length };
  }),
  route('post', '/visualizer/recommend', ({ request, body }) => {
    currentUser(request);
    const parsed = RecommendInput.safeParse(body);
    if (!parsed.success) throw bad('অনুরোধটি সঠিক নয়।', 'The request is not valid.');
    return rulesRecommend(mockCandidates(), parsed.data);
  }),
  // Server surface detection needs the model on a backend; the demo has none, so it reports itself unavailable
  // and photo mode keeps the in-browser model and manual corners.
  http.post(V('/visualizer/segment'), ({ request }) => {
    try {
      currentUser(request);
    } catch (e) {
      if (e instanceof HttpError) return e.response;
      throw e;
    }
    return new HttpError(
      503,
      'SERVER_ERROR',
      'ডেমোতে সার্ভারে খোঁজা চালু নেই।',
      'Server detection is not available in the demo.',
    ).response;
  }),
  // Server room depth: the same as detection, unavailable in the demo (the room layout then runs in the browser
  // only, or is skipped).
  http.post(V('/visualizer/depth'), ({ request }) => {
    try {
      currentUser(request);
    } catch (e) {
      if (e instanceof HttpError) return e.response;
      throw e;
    }
    return new HttpError(
      503,
      'SERVER_ERROR',
      'ডেমোতে সার্ভারে ঘরের গভীরতা মাপা চালু নেই।',
      'Server room measuring is not available in the demo.',
    ).response;
  }),
  route('post', '/visualizer/uploads', ({ request, body }) => {
    const user = currentUser(request);
    const isAdmin = user.roles.some((r) => r.role === 'admin' && r.status === 'approved');
    if (body.kind === 'room' || body.kind === 'thumb') {
      // A saved design's room photo or rendered image: any signed-in user, kept private to them.
      const type = str(body.contentType);
      if (!(DESIGN_IMAGE_TYPES as readonly string[]).includes(type))
        throw bad('শুধু JPEG বা WebP ছবি।', 'Only JPEG or WebP images.');
      const bytes = Number(body.bytes);
      if (!Number.isInteger(bytes) || bytes < 1 || bytes > MAX_DESIGN_IMAGE_BYTES)
        throw bad('ছবি ৫ এমবির বেশি হতে পারবে না।', 'Images can be at most 5 MB.');
      const key = `${designKeyPrefix(body.kind, user.id)}${crypto.randomUUID()}.${type === 'image/webp' ? 'webp' : 'jpg'}`;
      return HttpResponse.json(
        { key, uploadUrl: fileUrl(key), publicUrl: null, expiresIn: 300, headers: { 'Content-Type': type } },
        { status: 201 },
      );
    }
    if (body.kind !== 'face') throw bad('ধরন সঠিক নয়।', 'kind must be one of: face, room, thumb');
    const productId = str(body.productId);
    const p = product(productId);
    if (!isAdmin) {
      const { partner } = requirePartner(request);
      if (p.partnerId !== partner.id) throw E.denied();
    }
    const type = str(body.contentType);
    if (!(FACE_TYPES as readonly string[]).includes(type))
      throw bad('শুধু WebP বা JPEG ছবি।', 'Only WebP or JPEG images.');
    const bytes = Number(body.bytes);
    if (!Number.isInteger(bytes) || bytes < 1 || bytes > MAX_FACE_BYTES)
      throw bad('ছবি ৩ এমবির বেশি হতে পারবে না।', 'Images can be at most 3 MB.');
    const key = `textures/${productId}/${user.id}-${crypto.randomUUID()}.${type === 'image/webp' ? 'webp' : 'jpg'}`;
    return HttpResponse.json(
      {
        key,
        uploadUrl: fileUrl(key),
        publicUrl: fileUrl(key),
        expiresIn: 300,
        headers: { 'Content-Type': type },
      },
      { status: 201 },
    );
  }),

  // Presigned-upload stand-ins: raw binary bodies, so these do not use route() (which parses JSON).
  http.put(V(`${FILES}*`), async ({ request }) => {
    const key = decodeURIComponent(new URL(request.url).pathname.split(FILES)[1] ?? '');
    const data = await request.arrayBuffer();
    const limit = key.startsWith('textures/')
      ? MAX_FACE_BYTES
      : key.startsWith('rooms/') || key.startsWith('thumbs/')
        ? MAX_DESIGN_IMAGE_BYTES
        : 0;
    if (data.byteLength > limit) return new HttpResponse(null, { status: 400 });
    await mockFiles.put(key, {
      type: request.headers.get('Content-Type') ?? 'application/octet-stream',
      data,
    });
    return new HttpResponse(null, { status: 200 });
  }),
  http.get(V(`${FILES}*`), async ({ request }) => {
    const key = decodeURIComponent(new URL(request.url).pathname.split(FILES)[1] ?? '');
    const file = await mockFiles.get(key);
    if (!file) return new HttpResponse(null, { status: 404 });
    return new HttpResponse(file.data, { headers: { 'Content-Type': file.type || 'image/webp' } });
  }),

  route('get', '/partner/visualizer-assets', ({ request, url }) => {
    const { user } = requirePartner(request);
    const productId = url.searchParams.get('productId');
    return getDb()
      .vizAssets.filter((a) => a.uploadedBy === user.id && (!productId || a.productId === productId))
      .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))
      .map(toAsset);
  }),

  route('post', '/partner/visualizer-assets', async ({ request, body }) => {
    const { user, partner } = requirePartner(request);
    const productId = str(body.productId);
    const p = product(productId);
    if (p.partnerId !== partner.id) throw E.denied();
    const parsed = await parseBody(body, { productId, userId: user.id, isAdmin: false });
    const rec = newRecord(productId, user.id, parsed);
    getDb().vizAssets.push(rec);
    commit();
    return HttpResponse.json(toAsset(rec), { status: 201 });
  }),

  route('patch', '/partner/visualizer-assets/:id', async ({ request, params, body }) => {
    const { user } = requirePartner(request);
    const a = findAsset(params.id!);
    if (!a || a.uploadedBy !== user.id) throw E.notFound();
    if (!['pending', 'rejected'].includes(a.status))
      throw E.conflict(
        'অনুমোদিত টেক্সচার বদলানো যায় না। নতুন টেক্সচার যোগ করুন।',
        'Approved textures cannot be changed. Add a new texture instead.',
      );
    const parsed = await parseBody(body, {
      productId: a.productId,
      userId: user.id,
      isAdmin: false,
      partial: true,
      current: a,
    });
    if (parsed.faces) {
      const kept = new Set(parsed.faces.map((f) => f.key));
      await mockFiles.remove(a.faces.map((f) => f.key).filter((k) => !kept.has(k)));
      a.faces = parsed.faces;
    }
    Object.assign(a, parsed.data, {
      status: 'pending',
      reviewNote: null,
      reviewedAt: null,
      updatedAt: now(),
    });
    commit();
    return toAsset(a);
  }),

  route('get', '/admin/visualizer-assets', ({ request, url }) => {
    requireRole(request, 'admin');
    const status = url.searchParams.get('status');
    const productId = url.searchParams.get('productId');
    const items = getDb()
      .vizAssets.filter((a) => (!status || a.status === status) && (!productId || a.productId === productId))
      .sort((x, y) =>
        status === 'pending'
          ? x.createdAt.localeCompare(y.createdAt)
          : y.updatedAt.localeCompare(x.updatedAt),
      );
    return { items: items.map(toAsset), total: items.length };
  }),

  route('post', '/admin/visualizer-assets', async ({ request, body }) => {
    const { user } = requireRole(request, 'admin');
    const productId = str(body.productId);
    const p = product(productId);
    const status = body.status === undefined ? 'approved' : body.status;
    if (status !== 'approved' && status !== 'pending')
      throw bad('অবস্থা সঠিক নয়।', 'status must be pending or approved');
    const parsed = await parseBody(body, { productId, userId: user.id, isAdmin: true });
    if (status === 'approved') sizeConflict(p, parsed.data as { widthMm: number; lengthMm: number });
    const rec = newRecord(productId, user.id, parsed);
    if (status === 'approved') Object.assign(rec, { status: 'approved', reviewedAt: now() });
    getDb().vizAssets.push(rec);
    commit();
    return HttpResponse.json(toAsset(rec), { status: 201 });
  }),

  route('patch', '/admin/visualizer-assets/:id', ({ request, params, body }) => {
    requireRole(request, 'admin');
    const a = findAsset(params.id!);
    if (!a) throw E.notFound();
    const note = str(body.reviewNote).trim().slice(0, 500);
    if (body.status === 'rejected') {
      if (!note)
        throw bad('বাতিলের কারণ লিখুন।', 'Write why it is rejected, so the partner knows what to fix.');
      Object.assign(a, { status: 'rejected', reviewNote: note, reviewedAt: now(), updatedAt: now() });
    } else if (body.status === 'approved') {
      sizeConflict(product(a.productId), a);
      Object.assign(a, { status: 'approved', reviewNote: note || null, reviewedAt: now(), updatedAt: now() });
    } else {
      throw bad('অবস্থা সঠিক নয়।', 'status must be approved or rejected');
    }
    commit();
    return toAsset(a);
  }),

  route('delete', '/admin/visualizer-assets/:id', async ({ request, params }) => {
    requireRole(request, 'admin');
    const db = getDb();
    const a = findAsset(params.id!);
    if (!a) throw E.notFound();
    db.vizAssets = db.vizAssets.filter((x) => x.id !== a.id);
    await mockFiles.remove(a.faces.map((f) => f.key));
    commit();
    return { id: a.id, deleted: true as const };
  }),
];
