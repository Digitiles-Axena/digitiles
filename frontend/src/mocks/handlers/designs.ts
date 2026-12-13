import { HttpResponse } from 'msw';
import { isPhotoMode, type Design, type DesignSummary, type SharedDesign } from '@/contracts';
import { API_BASE } from '@/services/http';
import { commit, getDb, nextId, type DesignRecord } from '../db';
import { mockFiles } from '../files';
import { E, currentUser, route, str } from '../http';

/** Mock of the backend's designs API (backend/src/controllers/designController.js), with the same rules. */

const MODES = ['photo', 'room3d', 'ar'] as const;
const ROOM_TYPES = ['bathroom', 'kitchen', 'living', 'bedroom', 'balcony', 'office'] as const;
const SURFACE_IDS = ['floor', 'wall-0', 'wall-1', 'wall-2', 'wall-3'] as const;
const MAX_DESIGNS = 100;
export const MAX_DESIGN_IMAGE_BYTES = 5 * 1024 * 1024;
export const DESIGN_IMAGE_TYPES = ['image/jpeg', 'image/webp'] as const;

const fileUrl = (key: string) => `${API_BASE}/v1/visualizer/files/${key}`;
const now = () => new Date().toISOString();
const bad = (bn: string, en: string) => E.validation(bn, en);
/** A non-identifying folder per user (FNV-1a), like the backend's keyed hash: share links must not reveal the owner. */
function ownerFolder(userId: string) {
  let h = 0x811c9dc5;
  for (const ch of `design-images:${userId}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
export const designKeyPrefix = (kind: 'room' | 'thumb', userId: string) =>
  `${kind === 'room' ? 'rooms' : 'thumbs'}/${ownerFolder(userId)}/`;

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function own(request: Request, id: string): DesignRecord {
  const user = currentUser(request);
  const d = getDb().designs.find((x) => x.id === id);
  if (!d || d.userId !== user.id) throw E.notFound();
  return d;
}

async function checkImage(key: unknown, kind: 'room' | 'thumb', userId: string) {
  const k = str(key);
  if (!k.startsWith(designKeyPrefix(kind, userId)) || k.includes('..'))
    throw bad('ছবিটি আপনার আপলোড নয়।', 'The image is not one of your uploads.');
  if (!(await mockFiles.get(k)))
    throw bad('ছবি আপলোড হয়নি। আবার আপলোড করুন।', 'The image was not uploaded. Upload it again.');
  return k;
}

function checkSurfaces(list: unknown): DesignRecord['surfaces'] {
  if (!Array.isArray(list) || list.length === 0 || list.length > 12)
    throw bad('তল সঠিক নয়।', 'surfaces must be a list of 1 to 12.');
  const db = getDb();
  const seen = new Set<string>();
  for (const s of list as DesignRecord['surfaces']) {
    if (!(SURFACE_IDS as readonly string[]).includes(s?.id) || seen.has(s.id))
      throw bad('তল সঠিক নয়।', 'Each surface may appear once.');
    seen.add(s.id);
    if (s.productId !== null && !db.products.some((p) => p.id === s.productId))
      throw bad('পণ্যটি পাওয়া যায়নি।', `Unknown product: ${s.productId}`);
    if (!Number.isInteger(s.boxes) || s.boxes < 0)
      throw bad('বাক্স সংখ্যা সঠিক নয়।', 'boxes must be 0 or more.');
  }
  if (!(list as DesignRecord['surfaces']).some((s) => s.productId))
    throw bad('অন্তত একটি তলে টাইল দিন।', 'At least one surface needs a product.');
  return list as DesignRecord['surfaces'];
}

function checkTitle(v: unknown) {
  const title = str(v).trim();
  if (title.length < 1 || title.length > 80)
    throw bad('নাম ১–৮০ অক্ষরের হতে হবে।', 'Title must be 1 to 80 characters.');
  return title;
}

const shareUrlOf = (d: DesignRecord) => (d.shareToken ? `/visualizer/d/${d.shareToken}` : null);

function toDesign(d: DesignRecord): Design {
  return {
    id: d.id,
    title: d.title,
    mode: d.mode,
    roomType: d.roomType,
    room: d.room,
    camera: d.camera,
    surfaces: d.surfaces,
    photo: d.photo ? { url: fileUrl(d.photo.key), width: d.photo.width, height: d.photo.height } : null,
    thumbUrl: fileUrl(d.thumbKey),
    shareUrl: shareUrlOf(d),
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

const toSummary = (d: DesignRecord): DesignSummary => ({
  id: d.id,
  title: d.title,
  mode: d.mode,
  roomType: d.roomType,
  thumbUrl: fileUrl(d.thumbKey),
  products: d.surfaces
    .filter((s) => s.productId)
    .map((s) => ({ productId: s.productId!, surface: s.id, boxes: s.boxes })),
  shareUrl: shareUrlOf(d),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

export const designHandlers = [
  route('get', '/designs', ({ request }) => {
    const user = currentUser(request);
    return getDb()
      .designs.filter((d) => d.userId === user.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toSummary);
  }),

  route('post', '/designs', async ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const title = checkTitle(body.title);
    const mode = str(body.mode) as DesignRecord['mode'];
    if (!MODES.includes(mode)) throw bad('ধরন সঠিক নয়।', 'mode must be photo, room3d or ar.');
    const roomType = str(body.roomType) as DesignRecord['roomType'];
    if (!ROOM_TYPES.includes(roomType)) throw bad('ঘরের ধরন সঠিক নয়।', 'roomType is not valid.');
    const surfaces = checkSurfaces(body.surfaces);
    if (db.designs.filter((d) => d.userId === user.id).length >= MAX_DESIGNS)
      throw E.conflict(
        'সর্বোচ্চ ১০০টি ডিজাইন রাখা যায়। একটি মুছে আবার চেষ্টা করুন।',
        'You can keep up to 100 designs. Delete one to save another.',
      );
    const photo = body.photo as DesignRecord['photo'];
    if (isPhotoMode(mode)) {
      if (!photo || !body.camera) throw bad('ছবি ও মাপ দরকার।', 'A photo design needs its photo and marks.');
      await checkImage(photo.key, 'room', user.id);
    }
    const thumbKey = await checkImage(body.thumbKey, 'thumb', user.id);
    const d: DesignRecord = {
      id: nextId('ds'),
      userId: user.id,
      title,
      mode,
      roomType,
      room: body.room as DesignRecord['room'],
      camera: isPhotoMode(mode) ? (body.camera as DesignRecord['camera']) : null,
      surfaces,
      photo: isPhotoMode(mode) ? photo : null,
      thumbKey,
      shareToken: null,
      sharedAt: null,
      createdAt: now(),
      updatedAt: now(),
    };
    db.designs.push(d);
    commit();
    return HttpResponse.json(toDesign(d), { status: 201 });
  }),

  route('get', '/designs/:id', ({ request, params }) => toDesign(own(request, params.id!))),

  route('patch', '/designs/:id', async ({ request, params, body }) => {
    const d = own(request, params.id!);
    if (body.mode !== undefined || body.photo !== undefined)
      throw bad('ধরন বা ছবি বদলানো যায় না।', 'mode and photo cannot be changed; save a new design instead.');
    const next: Partial<DesignRecord> = {};
    if (body.title !== undefined) next.title = checkTitle(body.title);
    if (body.surfaces !== undefined) next.surfaces = checkSurfaces(body.surfaces);
    if (body.room !== undefined) next.room = body.room as DesignRecord['room'];
    if (body.camera !== undefined && isPhotoMode(d.mode)) next.camera = body.camera as DesignRecord['camera'];
    let oldThumb: string | null = null;
    if (body.thumbKey !== undefined && body.thumbKey !== d.thumbKey) {
      next.thumbKey = await checkImage(body.thumbKey, 'thumb', d.userId);
      oldThumb = d.thumbKey;
    }
    if (Object.keys(next).length === 0) throw bad('কিছু বদলানো হয়নি।', 'Nothing to change.');
    Object.assign(d, next, { updatedAt: now() });
    if (oldThumb) await mockFiles.remove([oldThumb]);
    commit();
    return toDesign(d);
  }),

  route('delete', '/designs/:id', async ({ request, params }) => {
    const d = own(request, params.id!);
    const db = getDb();
    db.designs = db.designs.filter((x) => x.id !== d.id);
    await mockFiles.remove([d.thumbKey, ...(d.photo ? [d.photo.key] : [])]);
    commit();
    return { id: d.id, deleted: true };
  }),

  route('post', '/designs/:id/share', ({ request, params }) => {
    const d = own(request, params.id!);
    if (!d.shareToken) {
      d.shareToken = newToken();
      d.sharedAt = now();
      commit();
    }
    return { shareUrl: shareUrlOf(d) };
  }),

  route('delete', '/designs/:id/share', ({ request, params }) => {
    const d = own(request, params.id!);
    d.shareToken = null;
    d.sharedAt = null;
    commit();
    return { shareUrl: null };
  }),

  route('get', '/shared/designs/:token', ({ params }): SharedDesign => {
    const db = getDb();
    const d = params.token ? db.designs.find((x) => x.shareToken === params.token) : undefined;
    if (!d) throw E.notFound();
    const totals = new Map<string, { surfaces: DesignRecord['surfaces'][number]['id'][]; boxes: number }>();
    for (const s of d.surfaces) {
      if (!s.productId) continue;
      const cur = totals.get(s.productId) ?? { surfaces: [], boxes: 0 };
      cur.surfaces.push(s.id);
      cur.boxes += s.boxes;
      totals.set(s.productId, cur);
    }
    return {
      title: d.title,
      mode: d.mode,
      roomType: d.roomType,
      imageUrl: fileUrl(d.thumbKey),
      products: [...totals.entries()].flatMap(([id, t]) => {
        const p = db.products.find((x) => x.id === id);
        if (!p) return [];
        return [
          {
            id: p.id,
            slug: p.slug,
            name: p.name,
            brand: db.brands.find((b) => b.id === p.brandId)?.name ?? null,
            size: p.variants[0]?.size ?? null,
            imageUrl: null,
            surfaces: t.surfaces,
            quantityBoxes: t.boxes,
          },
        ];
      }),
      sharedAt: d.sharedAt,
    };
  }),
];
