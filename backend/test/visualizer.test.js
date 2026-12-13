const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { loadApp, token } = require('./helpers');

const ADMIN = token(1, ['ADMIN']);
const PARTNER = token(2, ['PARTNER']);
const OTHER_PARTNER = token(3, ['PARTNER']);
const CUSTOMER = token(4, ['CUSTOMER']);

let app, db, r2;

beforeEach(() => {
  ({ app, db, r2 } = loadApp());
  db.users.push({ id: 1, username: 'admin' }, { id: 2, username: 'dealer' }, { id: 3, username: 'other' });
  db.products.push(
    { id: 10, name: 'Statuario Venato', brand: 'Probity', size: '600x600', finish: 'Glossy', widthMm: null, lengthMm: null, thicknessMm: null, surfaces: [], referencePricePerBox: null, sqftPerBox: null },
    { id: 11, name: 'Apollo Crema', brand: 'Probity', size: '600x1200', finish: null, widthMm: 600, lengthMm: 1200, thicknessMm: '9.50', surfaces: ['floor'], referencePricePerBox: null, sqftPerBox: null }
  );
  db.listings.push({ partnerId: 2, productId: 10 });
});

/** Puts an uploaded face in fake R2 and returns its face entry. */
function uploaded(key, width = 1024, height = 1024, type = 'image/webp', bytes = 200000) {
  r2.objects.set(key, { contentLength: bytes, contentType: type });
  return { key, width, height };
}

const assetBody = (overrides = {}) => ({
  productId: 10,
  source: 'CATALOGUE_CROP',
  sourceRef: 'probity/600x600-statuario-with-logo/p-005',
  widthMm: 600,
  lengthMm: 600,
  surfaces: ['floor', 'wall'],
  finish: 'glossy',
  faces: [uploaded('textures/10/2-a.webp')],
  ...overrides,
});

/* ---------- uploads ---------- */

test('upload needs a token', async () => {
  const r = await request(app).post('/api/visualizer/uploads').send({ kind: 'face' });
  assert.equal(r.status, 401);
});

test('customers cannot upload tile images', async () => {
  const r = await request(app)
    .post('/api/visualizer/uploads')
    .set('Authorization', CUSTOMER)
    .send({ kind: 'face', contentType: 'image/webp', bytes: 1000, productId: 10 });
  assert.equal(r.status, 403);
});

test('partner gets a presigned URL under their own key prefix', async () => {
  const r = await request(app)
    .post('/api/visualizer/uploads')
    .set('Authorization', PARTNER)
    .send({ kind: 'face', contentType: 'image/webp', bytes: 1000, productId: 10 });
  assert.equal(r.status, 201);
  assert.match(r.body.key, /^textures\/10\/2-[0-9a-f-]+\.webp$/);
  assert.match(r.body.uploadUrl, /^https:\/\/r2\.test\/upload\//);
  assert.equal(r.body.headers['Content-Type'], 'image/webp');
});

test('partner cannot upload for a product they do not list', async () => {
  const r = await request(app)
    .post('/api/visualizer/uploads')
    .set('Authorization', PARTNER)
    .send({ kind: 'face', contentType: 'image/webp', bytes: 1000, productId: 11 });
  assert.equal(r.status, 403);
});

test('upload rejects wrong type, size and kind', async () => {
  const base = { kind: 'face', contentType: 'image/webp', bytes: 1000, productId: 10 };
  for (const body of [
    { ...base, contentType: 'image/gif' },
    { ...base, bytes: 4 * 1024 * 1024 },
    { ...base, kind: 'avatar' },
  ]) {
    const r = await request(app).post('/api/visualizer/uploads').set('Authorization', ADMIN).send(body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
});

test('upload answers 503 when R2 is not configured', async () => {
  r2.configured = false;
  const r = await request(app)
    .post('/api/visualizer/uploads')
    .set('Authorization', ADMIN)
    .send({ kind: 'face', contentType: 'image/webp', bytes: 1000, productId: 10 });
  assert.equal(r.status, 503);
});

/* ---------- partner assets ---------- */

test('partner creates a pending asset for a listed product', async () => {
  const r = await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.status, 'PENDING');
  assert.equal(r.body.faces[0].url, 'https://textures.test/textures/10/2-a.webp');
  assert.equal(r.body.product.name, 'Statuario Venato');
});

test('partner cannot reference another user\'s upload key', async () => {
  const r = await request(app)
    .post('/api/partner/visualizer-assets')
    .set('Authorization', PARTNER)
    .send(assetBody({ faces: [uploaded('textures/10/3-x.webp')] }));
  assert.equal(r.status, 400);
});

test('asset is refused when the image proportions do not match the tile size', async () => {
  const r = await request(app)
    .post('/api/partner/visualizer-assets')
    .set('Authorization', PARTNER)
    .send(assetBody({ faces: [uploaded('textures/10/2-b.webp', 1024, 512)] }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /proportions/);
});

test('a 600 x 1200 tile accepts landscape and portrait images', async () => {
  const body = { widthMm: 600, lengthMm: 1200 };
  for (const [w, h] of [[512, 1024], [1024, 512]]) {
    const r = await request(app)
      .post('/api/partner/visualizer-assets')
      .set('Authorization', PARTNER)
      .send(assetBody({ ...body, faces: [uploaded(`textures/10/2-${w}.webp`, w, h)] }));
    assert.equal(r.status, 201, r.text);
  }
});

test('asset is refused when a face was never uploaded', async () => {
  const r = await request(app)
    .post('/api/partner/visualizer-assets')
    .set('Authorization', PARTNER)
    .send(assetBody({ faces: [{ key: 'textures/10/2-missing.webp', width: 1024, height: 1024 }] }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /not uploaded/);
});

test('partner sees only their own assets', async () => {
  await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  const mine = await request(app).get('/api/partner/visualizer-assets').set('Authorization', PARTNER);
  const theirs = await request(app).get('/api/partner/visualizer-assets').set('Authorization', OTHER_PARTNER);
  assert.equal(mine.body.length, 1);
  assert.equal(theirs.body.length, 0);
});

test('partner edits a rejected asset, which goes back to pending and removes replaced images', async () => {
  const created = await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  await request(app)
    .patch(`/api/admin/visualizer-assets/${created.body.id}`)
    .set('Authorization', ADMIN)
    .send({ status: 'REJECTED', reviewNote: 'Logo visible in the corner' });
  const r = await request(app)
    .patch(`/api/partner/visualizer-assets/${created.body.id}`)
    .set('Authorization', PARTNER)
    .send({ faces: [uploaded('textures/10/2-c.webp')] });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'PENDING');
  assert.equal(r.body.reviewNote, null);
  assert.deepEqual(r2.deleted, ['textures/10/2-a.webp']);
});

test('approved assets cannot be edited by the partner, and other partners get 404', async () => {
  const created = await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  const other = await request(app)
    .patch(`/api/partner/visualizer-assets/${created.body.id}`)
    .set('Authorization', OTHER_PARTNER)
    .send({ finish: 'matt' });
  assert.equal(other.status, 404);
  await request(app).patch(`/api/admin/visualizer-assets/${created.body.id}`).set('Authorization', ADMIN).send({ status: 'APPROVED' });
  const r = await request(app)
    .patch(`/api/partner/visualizer-assets/${created.body.id}`)
    .set('Authorization', PARTNER)
    .send({ finish: 'matt' });
  assert.equal(r.status, 409);
});

/* ---------- admin review ---------- */

test('only admins can review', async () => {
  const r = await request(app).patch('/api/admin/visualizer-assets/1').set('Authorization', PARTNER).send({ status: 'APPROVED' });
  assert.equal(r.status, 403);
});

test('rejecting needs a note', async () => {
  const created = await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  const r = await request(app)
    .patch(`/api/admin/visualizer-assets/${created.body.id}`)
    .set('Authorization', ADMIN)
    .send({ status: 'REJECTED' });
  assert.equal(r.status, 400);
});

test('approving fills missing product size, surfaces and finish, and makes the product visualizer-ready', async () => {
  const created = await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  const before = await request(app).get('/api/products/10');
  assert.equal(before.body.visualizer, null);

  const r = await request(app)
    .patch(`/api/admin/visualizer-assets/${created.body.id}`)
    .set('Authorization', ADMIN)
    .send({ status: 'APPROVED' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'APPROVED');
  const product = db.products.find((p) => p.id === 10);
  assert.equal(product.widthMm, 600);
  assert.deepEqual(product.surfaces, ['floor', 'wall']);
  assert.equal(product.finish, 'Glossy', 'existing finish is kept');

  const after = await request(app).get('/api/products/10');
  assert.equal(after.status, 200);
  assert.equal(after.body.visualizer.widthMm, 600);
  assert.equal(after.body.visualizer.finish, 'glossy');
  assert.deepEqual(after.body.visualizer.faces, [
    { url: 'https://textures.test/textures/10/2-a.webp', width: 1024, height: 1024 },
  ]);
  assert.equal('visualizerAssets' in after.body, false);
});

test('approval is refused when the product already has a different size', async () => {
  const r = await request(app)
    .post('/api/admin/visualizer-assets')
    .set('Authorization', ADMIN)
    .send(assetBody({ productId: 11, faces: [uploaded('textures/11/1-a.webp')] }));
  assert.equal(r.status, 409);
  assert.match(r.body.error, /600 x 1200/);
});

test('admin-created asset is approved directly, and thickness comes back as a number', async () => {
  const r = await request(app)
    .post('/api/admin/visualizer-assets')
    .set('Authorization', ADMIN)
    .send(assetBody({ productId: 11, widthMm: 1200, lengthMm: 600, faces: [uploaded('textures/11/1-a.webp', 2048, 1024)] }));
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.status, 'APPROVED');
  const p = await request(app).get('/api/products/11');
  assert.equal(p.body.thicknessMm, 9.5);
  assert.equal(p.body.visualizer.thicknessMm, 9.5);
});

test('admin list filters by status', async () => {
  await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  const pending = await request(app).get('/api/admin/visualizer-assets?status=PENDING').set('Authorization', ADMIN);
  assert.equal(pending.body.total, 1);
  assert.equal(pending.body.items[0].uploader.username, 'dealer');
  const bad = await request(app).get('/api/admin/visualizer-assets?status=NOPE').set('Authorization', ADMIN);
  assert.equal(bad.status, 400);
});

test('admin delete removes the asset and its images', async () => {
  const created = await request(app).post('/api/partner/visualizer-assets').set('Authorization', PARTNER).send(assetBody());
  const r = await request(app).delete(`/api/admin/visualizer-assets/${created.body.id}`).set('Authorization', ADMIN);
  assert.equal(r.status, 200);
  assert.equal(db.assets.length, 0);
  assert.deepEqual(r2.deleted, ['textures/10/2-a.webp']);
});
