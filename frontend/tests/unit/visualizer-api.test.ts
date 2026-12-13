import { beforeEach, describe, expect, it } from 'vitest';
import { ProductCard, VisualizerAsset } from '@/contracts';
import { dispatchMock } from '@/mocks/server-dispatch';
import { getDb, resetDb } from '@/mocks/db';
import { toCard } from '@/mocks/http';
import { encodeSession, SESSION_COOKIE } from '@/mocks/session';
import { mapProductCard, mapVisualizerAsset } from '@/services/real/mappers';
import { BackendProduct, BackendVisualizerAsset } from '@/services/real/schemas';

const ORIGIN = 'http://localhost';
const cookie = (userId: string) => `${SESSION_COOKIE}=${encodeURIComponent(encodeSession(userId))}`;

async function call(userId: string | null, method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (userId) headers.cookie = cookie(userId);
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

/** Requests a ticket and PUTs a small blob to it, like uploadFace(). Returns the key. */
async function upload(userId: string, productId: string) {
  const t = await call(userId, 'POST', '/visualizer/uploads', {
    kind: 'face',
    productId,
    contentType: 'image/webp',
    bytes: 4,
  });
  expect(t.status).toBe(201);
  const put = await dispatchMock(
    new Request(`${ORIGIN}${t.body.uploadUrl}`, {
      method: 'PUT',
      headers: t.body.headers,
      // Raw bytes: jsdom's Blob is not understood by Node's Request (it would send "[object Blob]").
      body: new Uint8Array([1, 2, 3, 4]),
    }),
  );
  expect(put.status).toBe(200);
  return t.body.key as string;
}

const input = (productId: string, key: string, over: Record<string, unknown> = {}) => ({
  productId,
  source: 'catalogue_crop',
  sourceRef: 'probity/glossy/p-010',
  widthMm: 600,
  lengthMm: 600,
  surfaces: ['floor'],
  finish: 'glossy',
  allowRotation: true,
  faces: [{ key, width: 1024, height: 1024 }],
  ...over,
});

beforeEach(() => {
  resetDb();
});

describe('mock visualizer API', () => {
  it('lets a partner upload and submit a texture for their own product, then an admin approve it', async () => {
    const key = await upload('u-partner', 'pr-alpine');
    expect(key).toMatch(/^textures\/pr-alpine\/u-partner-/);

    const created = await call('u-partner', 'POST', '/partner/visualizer-assets', input('pr-alpine', key));
    expect(created.status).toBe(201);
    const asset = VisualizerAsset.parse(created.body);
    expect(asset.status).toBe('pending');

    const product = getDb().products.find((p) => p.id === 'pr-alpine')!;
    expect(toCard(product).visualizer).toBeNull();

    const queue = await call('u-admin', 'GET', '/admin/visualizer-assets?status=pending');
    expect(queue.body.total).toBe(1);

    const approved = await call('u-admin', 'PATCH', `/admin/visualizer-assets/${asset.id}`, {
      status: 'approved',
    });
    expect(approved.status).toBe(200);
    const card = ProductCard.parse(toCard(product));
    expect(card.visualizer).toMatchObject({
      widthMm: 600,
      lengthMm: 600,
      surfaces: ['floor'],
      finish: 'glossy',
    });
    expect(card.visualizer!.faces[0]!.url).toContain(key);
  });

  it('serves uploaded files back', async () => {
    const key = await upload('u-partner', 'pr-alpine');
    const res = await dispatchMock(new Request(`${ORIGIN}/mock-api/v1/visualizer/files/${key}`));
    expect(res.status).toBe(200);
    expect((await res.blob()).size).toBe(4);
  });

  it('refuses uploads and textures for products the partner does not own', async () => {
    const t = await call('u-partner', 'POST', '/visualizer/uploads', {
      kind: 'face',
      productId: 'pr-greymortar',
      contentType: 'image/webp',
      bytes: 4,
    });
    expect(t.status).toBe(403);
    const customer = await call('u-customer', 'POST', '/visualizer/uploads', {
      kind: 'face',
      productId: 'pr-alpine',
      contentType: 'image/webp',
      bytes: 4,
    });
    expect(customer.status).toBe(403);
  });

  it('checks proportions, uploads and size conflicts like the backend', async () => {
    const key = await upload('u-partner', 'pr-alpine');
    const wrongShape = await call(
      'u-partner',
      'POST',
      '/partner/visualizer-assets',
      input('pr-alpine', key, { faces: [{ key, width: 1024, height: 512 }] }),
    );
    expect(wrongShape.status).toBe(422);

    const missing = await call(
      'u-partner',
      'POST',
      '/partner/visualizer-assets',
      input('pr-alpine', 'textures/pr-alpine/u-partner-nope.webp'),
    );
    expect(missing.status).toBe(422);

    const adminKey = await upload('u-admin', 'pr-alpine');
    const conflict = await call(
      'u-admin',
      'POST',
      '/admin/visualizer-assets',
      input('pr-alpine', adminKey, {
        widthMm: 600,
        lengthMm: 1200,
        faces: [{ key: adminKey, width: 512, height: 1024 }],
      }),
    );
    expect(conflict.status).toBe(409);
  });

  it('needs a note to reject, and lets the partner fix and resubmit', async () => {
    const key = await upload('u-partner', 'pr-alpine');
    const { body } = await call('u-partner', 'POST', '/partner/visualizer-assets', input('pr-alpine', key));
    const noNote = await call('u-admin', 'PATCH', `/admin/visualizer-assets/${body.id}`, {
      status: 'rejected',
    });
    expect(noNote.status).toBe(422);
    const rejected = await call('u-admin', 'PATCH', `/admin/visualizer-assets/${body.id}`, {
      status: 'rejected',
      reviewNote: 'Logo in the corner',
    });
    expect(rejected.body.status).toBe('rejected');
    const fixed = await call('u-partner', 'PATCH', `/partner/visualizer-assets/${body.id}`, {
      finish: 'matt',
    });
    expect(fixed.body).toMatchObject({ status: 'pending', reviewNote: null, finish: 'matt' });
  });

  it('keeps admin endpoints for admins', async () => {
    expect((await call('u-partner', 'GET', '/admin/visualizer-assets')).status).toBe(403);
    expect((await call(null, 'GET', '/partner/visualizer-assets')).status).toBe(401);
  });
});

describe('live backend mapping', () => {
  const backendAsset = {
    id: 7,
    productId: 42,
    status: 'PENDING',
    source: 'CATALOGUE_CROP',
    sourceRef: 'probity/glossy/p-010',
    widthMm: 600,
    lengthMm: 1200,
    surfaces: ['floor'],
    finish: 'glossy',
    roughness: null,
    allowRotation: false,
    faces: [
      {
        index: 0,
        key: 'textures/42/2-a.webp',
        url: 'https://t.example/textures/42/2-a.webp',
        width: 1024,
        height: 2048,
      },
      { index: 1, key: 'textures/42/2-b.webp', url: null, width: 1024, height: 2048 },
    ],
    reviewNote: null,
    reviewedAt: null,
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
    product: { id: 42, name: 'Apollo Crema', brand: 'Probity', size: '600x1200', finish: null },
    uploader: { id: 2, username: 'dealer' },
  };

  it('maps a backend asset to the frontend contract and drops faces without a URL', () => {
    const a = VisualizerAsset.parse(mapVisualizerAsset(BackendVisualizerAsset.parse(backendAsset)));
    expect(a).toMatchObject({
      id: '7',
      productId: '42',
      status: 'pending',
      source: 'catalogue_crop',
      uploaderName: 'dealer',
    });
    expect(a.faces).toHaveLength(1);
  });

  it('maps product visualizer info, and treats a missing field as not ready', () => {
    const base = {
      id: 42,
      categoryId: 1,
      name: 'Apollo Crema',
      listings: [],
      lowestPrice: null,
    };
    const ready = mapProductCard(
      BackendProduct.parse({
        ...base,
        visualizer: {
          assetId: 7,
          widthMm: 600,
          lengthMm: 1200,
          thicknessMm: 9.5,
          surfaces: ['floor'],
          finish: 'glossy',
          roughness: null,
          allowRotation: false,
          faces: [{ url: 'https://t.example/a.webp', width: 1024, height: 2048 }],
        },
      }),
    );
    expect(ProductCard.parse(ready).visualizer).toMatchObject({
      assetId: '7',
      widthMm: 600,
      thicknessMm: 9.5,
    });
    expect(mapProductCard(BackendProduct.parse(base)).visualizer).toBeNull();
  });
});
