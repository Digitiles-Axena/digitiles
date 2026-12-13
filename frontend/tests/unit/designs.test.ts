import { beforeEach, describe, expect, it } from 'vitest';
import { Design, DesignSummary, Rfq, SharedDesign } from '@/contracts';
import {
  fromCamera,
  parseRfqItems,
  photoDesignInput,
  productTotals,
  rfqHref,
  roomDesignInput,
  toCamera,
  toDesignSurfaces,
  toRoomDesign,
} from '@/domain/designs';
import { decodeRle } from '@/domain/masks';
import { newSetup } from '@/domain/photo-scene';
import { defaultDesign, surfaceQuantities, type SurfaceQuantity } from '@/domain/room';
import { dispatchMock } from '@/mocks/server-dispatch';
import { getDb, resetDb } from '@/mocks/db';
import { encodeSession, SESSION_COOKIE } from '@/mocks/session';

const ORIGIN = 'http://localhost';

async function call(userId: string | null, method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (userId) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(encodeSession(userId))}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await dispatchMock(
    new Request(`${ORIGIN}/mock-api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json().catch(() => null) };
}

/** Requests a ticket and PUTs a few bytes to it, like uploadDesignImage(). */
async function upload(userId: string, kind: 'room' | 'thumb') {
  const t = await call(userId, 'POST', '/visualizer/uploads', { kind, contentType: 'image/jpeg', bytes: 4 });
  expect(t.status).toBe(201);
  const put = await dispatchMock(
    new Request(`${ORIGIN}${t.body.uploadUrl}`, {
      method: 'PUT',
      headers: t.body.headers,
      body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    }),
  );
  expect(put.status).toBe(200);
  return t.body.key as string;
}

const rows = (pairs: [SurfaceQuantity['surface'], string, number][]): SurfaceQuantity[] =>
  pairs.map(([surface, productId, boxes]) => ({
    surface,
    productId,
    boxes,
    areaSqft: boxes * 10,
    wastagePct: 10,
    cost: 0,
  }));

function roomDesign() {
  const d = defaultDesign('bathroom', 'pr-alpine', 'pr-statuario');
  return d;
}

describe('design conversions', () => {
  it('stores every surface with its quantity and restores the same working design', () => {
    const d = roomDesign();
    d.surfaces.floor = { ...d.surfaces.floor, pattern: 'brick-half', groutMm: 3, offsetU: 120 };
    const r = rows([
      ['floor', 'pr-alpine', 14],
      ['wall-0', 'pr-statuario', 6],
    ]);
    const surfaces = toDesignSurfaces(d, r);
    expect(surfaces).toHaveLength(5);
    expect(surfaces[0]).toMatchObject({
      id: 'floor',
      productId: 'pr-alpine',
      boxes: 14,
      pattern: 'brick-half',
    });
    expect(surfaces[0]!.areaM2).toBeCloseTo(140 / 10.7639, 1);
    // A surface without a quantity row (product not shown) is stored without its product.
    expect(surfaces.find((s) => s.id === 'wall-1')).toMatchObject({ productId: null, boxes: 0 });

    const input = roomDesignInput('Bath', d, r, 'thumbs/u/x.jpg');
    const back = toRoomDesign(input.room, input.surfaces);
    expect(back.room).toEqual(d.room);
    expect(back.lighting).toBe(d.lighting);
    expect(back.surfaces.floor).toEqual(d.surfaces.floor);
    expect(back.surfaces['wall-0']).toEqual(d.surfaces['wall-0']);
  });

  it('round-trips photo marks, masks included', () => {
    const setup = newSetup(400, 300, 26);
    setup.scale = { edge: 'back', mm: 3000 };
    setup.bases = { 'wall-1': { p1: [300, 150], p2: [390, 260] } };
    setup.outlines = {
      floor: [
        [0, 200],
        [400, 200],
        [400, 300],
        [0, 300],
      ],
    };
    const data = new Uint8Array(40 * 30);
    for (let i = 600; i < 1200; i++) data[i] = 1;
    setup.masks = { floor: { width: 40, height: 30, data } };
    setup.prompts = { floor: [[0.5, 0.9, 1]] };

    const camera = toCamera(setup)!;
    expect(camera.masks.floor!.rle).toEqual([600, 600]);
    const json = JSON.parse(JSON.stringify(camera));
    const back = fromCamera(json, 400, 300);
    expect(back.quad).toEqual(setup.quad);
    expect(back.scale).toEqual(setup.scale);
    expect(back.bases).toEqual(setup.bases);
    expect(back.outlines).toEqual(setup.outlines);
    expect(back.prompts).toEqual(setup.prompts);
    expect(Array.from(back.masks.floor!.data)).toEqual(Array.from(data));
    expect(decodeRle(camera.masks.floor!.rle, 40, 30)).not.toBeNull();
  });

  it('does not build a photo design before a scale is set', () => {
    const setup = newSetup(400, 300, null);
    expect(toCamera(setup)).toBeNull();
    expect(photoDesignInput('x', roomDesign(), [], setup, 'rooms/u/p.jpg', 'thumbs/u/t.jpg')).toBeNull();
  });

  it('totals boxes per product and builds the RFQ link that parses back', () => {
    const totals = productTotals([
      { id: 'floor', productId: 'pr-alpine', boxes: 14 },
      { id: 'wall-0', productId: 'pr-statuario', boxes: 6 },
      { id: 'wall-1', productId: 'pr-statuario', boxes: 4 },
      { id: 'wall-2', productId: null, boxes: 0 },
    ]);
    expect(totals).toEqual([
      { productId: 'pr-alpine', surfaces: ['floor'], boxes: 14 },
      { productId: 'pr-statuario', surfaces: ['wall-0', 'wall-1'], boxes: 10 },
    ]);
    const href = rfqHref(totals, 'Bath & more');
    expect(href).toBe('/rfq/new?items=pr-alpine%3A14&items=pr-statuario%3A10&title=Bath+%26+more');
    const q = new URL(href, ORIGIN).searchParams;
    expect(parseRfqItems(q.getAll('items'))).toEqual([
      { productId: 'pr-alpine', boxes: 14 },
      { productId: 'pr-statuario', boxes: 10 },
    ]);
  });

  it('skips malformed RFQ items and merges repeats', () => {
    expect(parseRfqItems(['a:2', 'a:3', 'b:0', 'c:-1', ':4', 'd', 'e:1.5', '12:7'])).toEqual([
      { productId: 'a', boxes: 5 },
      { productId: '12', boxes: 7 },
    ]);
  });
});

describe('mock designs API', () => {
  beforeEach(() => {
    resetDb();
  });

  async function saveRoom(userId = 'u-customer') {
    const d = roomDesign();
    const r = surfaceQuantities(d, (id) => {
      const p = getDb().products.find((x) => x.id === id)!;
      return {
        id,
        widthMm: 600,
        lengthMm: 600,
        coveragePerBoxSqft: p.variants[0]!.coveragePerBoxSqft,
        pricePerBox: 0,
      };
    });
    const thumbKey = await upload(userId, 'thumb');
    return call(userId, 'POST', '/designs', roomDesignInput('Bathroom', d, r, thumbKey));
  }

  it('saves, lists, reads, updates and deletes a design for its owner only', async () => {
    const created = await saveRoom();
    expect(created.status).toBe(201);
    const design = Design.parse(created.body);
    expect(design.mode).toBe('room3d');
    expect(design.thumbUrl).toMatch(/\/visualizer\/files\/thumbs\/[0-9a-f]{8}\//);
    expect(design.thumbUrl).not.toContain('u-customer');

    const list = await call('u-customer', 'GET', '/designs');
    expect(DesignSummary.array().parse(list.body)).toHaveLength(1);
    expect((await call('u-pro', 'GET', `/designs/${design.id}`)).status).toBe(404);
    expect((await call('u-pro', 'DELETE', `/designs/${design.id}`)).status).toBe(404);
    expect((await call(null, 'GET', '/designs')).status).toBe(401);

    const renamed = await call('u-customer', 'PATCH', `/designs/${design.id}`, { title: 'Main bath' });
    expect(renamed.body.title).toBe('Main bath');
    expect((await call('u-customer', 'PATCH', `/designs/${design.id}`, { mode: 'photo' })).status).toBe(422);

    expect((await call('u-customer', 'DELETE', `/designs/${design.id}`)).status).toBe(200);
    expect((await call('u-customer', 'GET', '/designs')).body).toEqual([]);
  });

  it('rejects images that are not the user’s uploads and unknown products', async () => {
    const other = await upload('u-pro', 'thumb');
    const d = roomDesign();
    const bad = await call(
      'u-customer',
      'POST',
      '/designs',
      roomDesignInput('x', d, rows([['floor', 'pr-alpine', 3]]), other),
    );
    expect(bad.status).toBe(422);
    const mine = await upload('u-customer', 'thumb');
    const unknown = await call(
      'u-customer',
      'POST',
      '/designs',
      roomDesignInput('x', defaultDesign('living', 'nope', null), rows([['floor', 'nope', 3]]), mine),
    );
    expect(unknown.status).toBe(422);
  });

  it('shares a design without its photo and revokes the link', async () => {
    const { body } = await saveRoom();
    const s = await call('u-customer', 'POST', `/designs/${body.id}/share`);
    expect(s.body.shareUrl).toMatch(/^\/visualizer\/d\/[A-Za-z0-9_-]{22}$/);
    const token = s.body.shareUrl.split('/').pop();
    const again = await call('u-customer', 'POST', `/designs/${body.id}/share`);
    expect(again.body.shareUrl).toBe(s.body.shareUrl);

    const view = await call(null, 'GET', `/shared/designs/${token}`);
    expect(view.status).toBe(200);
    const shared = SharedDesign.parse(view.body);
    expect(shared.products.map((p) => p.id)).toEqual(['pr-alpine', 'pr-statuario']);
    expect(shared.products[1]!.surfaces).toEqual(['wall-0', 'wall-1', 'wall-2', 'wall-3']);
    expect(JSON.stringify(view.body)).not.toMatch(/rooms\/|camera|u-customer/);

    await call('u-customer', 'DELETE', `/designs/${body.id}/share`);
    expect((await call(null, 'GET', `/shared/designs/${token}`)).status).toBe(404);
  });

  it('keeps a photo design’s marks and photo, private to the owner', async () => {
    const setup = newSetup(400, 300, 26);
    setup.scale = { edge: 'back', mm: 3000 };
    const photoKey = await upload('u-customer', 'room');
    const thumbKey = await upload('u-customer', 'thumb');
    const d = roomDesign();
    const input = photoDesignInput(
      'My room',
      d,
      rows([['floor', 'pr-alpine', 9]]),
      setup,
      photoKey,
      thumbKey,
    )!;
    const created = await call('u-customer', 'POST', '/designs', input);
    expect(created.status).toBe(201);
    const design = Design.parse(created.body);
    expect(design.photo).toMatchObject({ width: 400, height: 300 });
    expect(design.camera?.scale.mm).toBe(3000);
    expect(design.surfaces.map((s) => s.id)).toEqual(['floor', 'wall-0', 'wall-1', 'wall-3']);
    // A photo uploaded by someone else cannot be used.
    const foreign = await upload('u-pro', 'room');
    const stolen = await call('u-customer', 'POST', '/designs', {
      ...input,
      photo: { ...input.photo, key: foreign },
    });
    expect(stolen.status).toBe(422);

    // A live AR snapshot is stored the same way, with its own mode; it needs the photo and marks too.
    const arPhoto = await upload('u-customer', 'room');
    const arThumb = await upload('u-customer', 'thumb');
    const ar = photoDesignInput(
      'AR floor',
      d,
      rows([['floor', 'pr-alpine', 9]]),
      setup,
      arPhoto,
      arThumb,
      'ar',
    )!;
    const arCreated = await call('u-customer', 'POST', '/designs', ar);
    expect(arCreated.status).toBe(201);
    const arDesign = Design.parse(arCreated.body);
    expect(arDesign.mode).toBe('ar');
    expect(arDesign.photo).toMatchObject({ width: 400, height: 300 });
    const noPhoto = await call('u-customer', 'POST', '/designs', { ...ar, photo: null });
    expect(noPhoto.status).toBe(422);
  });

  it('stores the products of a multi-product RFQ and routes it to their sellers', async () => {
    const r = await call('u-customer', 'POST', '/rfqs', {
      productId: 'pr-alpine',
      categoryId: getDb().products.find((p) => p.id === 'pr-alpine')!.categoryId,
      title: 'Bathroom tiles',
      quantity: 20,
      unit: 'box',
      district: 'dhaka',
      area: 'Gulshan',
      neededBy: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      items: [
        { productId: 'pr-alpine', boxes: 14 },
        { productId: 'pr-statuario', boxes: 6 },
      ],
    });
    expect(r.status).toBe(200);
    const rfq = Rfq.parse(r.body);
    expect(rfq.items.map((i) => [i.productId, i.boxes])).toEqual([
      ['pr-alpine', 14],
      ['pr-statuario', 6],
    ]);
    const sellers = new Set(
      ['pr-alpine', 'pr-statuario'].map((id) => getDb().products.find((p) => p.id === id)!.partnerId),
    );
    for (const s of sellers) expect(rfq.routedPartnerIds).toContain(s);
  });
});
