const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const path = require('path');
const { loadApp, token } = require('./helpers');

const OWNER = token(4, ['CUSTOMER']);
const OTHER = token(5, ['CUSTOMER']);

let app, db, r2, prefix;

beforeEach(() => {
  ({ app, db, r2 } = loadApp());
  ({ designKeyPrefix: prefix } = require(path.join(__dirname, '..', 'src', 'services', 'designs.js')));
  db.products.push(
    { id: 10, name: 'Statuario Venato', brand: 'Probity', size: '600x600', imageUrl: null },
    { id: 11, name: 'Apollo Crema', brand: 'Probity', size: '300x600', imageUrl: 'https://img.test/11.jpg' }
  );
});

function uploaded(key, type = 'image/jpeg', bytes = 300000) {
  r2.objects.set(key, { contentLength: bytes, contentType: type });
  return key;
}

const surface = (id, productId, boxes = 10) => ({
  id,
  productId,
  pattern: 'straight',
  orientation: 0,
  groutMm: 2,
  groutColour: '#9EA3A9',
  offsetU: 0,
  offsetV: 0,
  randomRotation: false,
  tiledHeightMm: null,
  paint: '#F2EFE9',
  boxes,
  areaM2: 12.5,
});

const room = { type: 'living', lengthMm: 4800, widthMm: 3600, heightMm: 2700, openings: [], lighting: 'daylight' };

const roomBody = (overrides = {}) => ({
  title: 'Living room',
  mode: 'ROOM3D',
  roomType: 'living',
  room,
  surfaces: [surface('floor', 10, 14), surface('wall-0', 11, 6), surface('wall-1', null, 0)],
  thumbKey: uploaded(`${prefix('thumb', 4)}a.jpg`),
  ...overrides,
});

const photoBody = (overrides = {}) => ({
  ...roomBody(),
  title: 'My lounge',
  mode: 'PHOTO',
  photoKey: uploaded(`${prefix('room', 4)}p.jpg`),
  photoW: 1600,
  photoH: 1200,
  camera: {
    focal35: 26,
    lens: 'exif',
    quad: [
      [400, 600],
      [1200, 600],
      [1500, 1100],
      [100, 1100],
    ],
    scale: { edge: 'back', mm: 3600 },
    bases: {},
    outlines: {},
    masks: { floor: { width: 64, height: 48, rle: [1000, 2072] } },
    prompts: {},
  },
  ...overrides,
});

const create = (body, auth = OWNER) => request(app).post('/api/designs').set('Authorization', auth).send(body);

test('designs need a token', async () => {
  const r = await request(app).get('/api/designs');
  assert.equal(r.status, 401);
});

test('upload tickets for room photos and rendered images go to the private bucket under the user', async () => {
  for (const kind of ['room', 'thumb']) {
    const r = await request(app)
      .post('/api/visualizer/uploads')
      .set('Authorization', OWNER)
      .send({ kind, contentType: 'image/jpeg', bytes: 400000 });
    assert.equal(r.status, 201);
    assert.ok(r.body.key.startsWith(prefix(kind, 4)), r.body.key);
    assert.match(r.body.key, /^(rooms|thumbs)\/[0-9a-f]{24}\/[0-9a-f-]+\.jpg$/);
    assert.equal(r.body.publicUrl, null);
  }
  const big = await request(app)
    .post('/api/visualizer/uploads')
    .set('Authorization', OWNER)
    .send({ kind: 'room', contentType: 'image/jpeg', bytes: 6 * 1024 * 1024 });
  assert.equal(big.status, 400);
  const png = await request(app)
    .post('/api/visualizer/uploads')
    .set('Authorization', OWNER)
    .send({ kind: 'room', contentType: 'image/png', bytes: 1000 });
  assert.equal(png.status, 400);
});

test('upload tickets answer 503 when R2 is not set up', async () => {
  r2.configured = false;
  const r = await request(app)
    .post('/api/visualizer/uploads')
    .set('Authorization', OWNER)
    .send({ kind: 'thumb', contentType: 'image/jpeg', bytes: 1000 });
  assert.equal(r.status, 503);
});

test('a 3D design is saved, listed and read back with signed image URLs', async () => {
  const r = await create(roomBody());
  assert.equal(r.status, 201);
  assert.equal(r.body.mode, 'ROOM3D');
  assert.equal(r.body.photo, null);
  assert.equal(r.body.thumbUrl, `https://r2.test/get/${prefix('thumb', 4)}a.jpg?signature=x`);
  assert.equal(r.body.shareUrl, null);
  assert.deepEqual(r.body.room, room);

  const list = await request(app).get('/api/designs').set('Authorization', OWNER);
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 1);
  assert.deepEqual(list.body[0].products, [
    { productId: 10, surface: 'floor', boxes: 14 },
    { productId: 11, surface: 'wall-0', boxes: 6 },
  ]);

  const one = await request(app).get(`/api/designs/${r.body.id}`).set('Authorization', OWNER);
  assert.equal(one.status, 200);
  assert.equal(one.body.surfaces.length, 3);
});

test('a photo design keeps its photo and marks', async () => {
  const r = await create(photoBody());
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.photo, {
    url: `https://r2.test/get/${prefix('room', 4)}p.jpg?signature=x`,
    width: 1600,
    height: 1200,
  });
  assert.equal(r.body.camera.scale.mm, 3600);
  assert.deepEqual(r.body.camera.masks.floor.rle, [1000, 2072]);
});

test('a live AR snapshot is saved like a photo design and keeps its mode', async () => {
  const r = await create(photoBody({ mode: 'AR_SNAPSHOT', title: 'AR floor' }));
  assert.equal(r.status, 201);
  assert.equal(r.body.mode, 'AR_SNAPSHOT');
  assert.equal(r.body.photo.width, 1600);
  assert.equal(r.body.camera.scale.mm, 3600);
  const noPhoto = await create(photoBody({ mode: 'AR_SNAPSHOT', photoKey: undefined }));
  assert.equal(noPhoto.status, 400);
  assert.match(noPhoto.body.error, /photoKey/);
  const noCamera = await create(photoBody({ mode: 'AR_SNAPSHOT', camera: undefined }));
  assert.equal(noCamera.status, 400);
});

test('designs are validated', async () => {
  const cases = [
    [{ title: '' }, /title/],
    [{ mode: 'AR' }, /mode/],
    [{ roomType: 'garage' }, /roomType/],
    [{ surfaces: [] }, /surfaces/],
    [{ surfaces: [surface('floor', null, 0)] }, /at least one surface/],
    [{ surfaces: [surface('floor', 10), surface('floor', 11)] }, /once/],
    [{ surfaces: [{ ...surface('floor', 10), pattern: 'zigzag' }] }, /pattern/],
    [{ surfaces: [{ ...surface('floor', 10), boxes: -1 }] }, /boxes/],
    [{ surfaces: [surface('floor', 99)] }, /Unknown product: 99/],
    [{ room: { ...room, lengthMm: 100 } }, /lengthMm/],
    [{ camera: { quad: [] } }, /camera is only for photo designs/],
  ];
  for (const [overrides, error] of cases) {
    const r = await create(roomBody(overrides));
    assert.equal(r.status, 400, JSON.stringify(overrides));
    assert.match(r.body.error, error);
  }
  const noPhoto = await create(photoBody({ photoKey: undefined }));
  assert.equal(noPhoto.status, 400);
  const noScale = await create(photoBody({ camera: { ...photoBody().camera, scale: null } }));
  assert.match(noScale.body.error, /scale/);
});

test('images must be the user\'s own uploads and present in R2', async () => {
  const foreign = await create(roomBody({ thumbKey: uploaded(`${prefix('thumb', 5)}x.jpg`) }));
  assert.equal(foreign.status, 400);
  assert.match(foreign.body.error, /not one of your uploads/);

  const missing = await create(roomBody({ thumbKey: `${prefix('thumb', 4)}never.jpg` }));
  assert.match(missing.body.error, /was not uploaded/);

  const wrongKind = await create(photoBody({ photoKey: uploaded(`${prefix('thumb', 4)}b.jpg`) }));
  assert.match(wrongKind.body.error, /photoKey is not one of your uploads/);

  const tooBig = await create(roomBody({ thumbKey: uploaded(`${prefix('thumb', 4)}big.jpg`, 'image/jpeg', 6 * 1024 * 1024) }));
  assert.match(tooBig.body.error, /up to 5 MB/);

  const sneaky = await create(roomBody({ thumbKey: `${prefix('thumb', 4)}../../${prefix('thumb', 5)}x.jpg` }));
  assert.equal(sneaky.status, 400);
});

test('only the owner can see, change or delete a design', async () => {
  const { body } = await create(roomBody());
  for (const [method, path] of [
    ['get', `/api/designs/${body.id}`],
    ['patch', `/api/designs/${body.id}`],
    ['delete', `/api/designs/${body.id}`],
    ['post', `/api/designs/${body.id}/share`],
    ['delete', `/api/designs/${body.id}/share`],
  ]) {
    const r = await request(app)[method](path).set('Authorization', OTHER).send({ title: 'Mine now' });
    assert.equal(r.status, 404, `${method} ${path}`);
  }
  const list = await request(app).get('/api/designs').set('Authorization', OTHER);
  assert.deepEqual(list.body, []);
  assert.equal(db.designs[0].title, 'Living room');
});

test('image folders do not reveal the user id and differ per user', () => {
  assert.notEqual(prefix('thumb', 4), prefix('thumb', 5));
  assert.ok(!prefix('thumb', 4).includes('/4/'));
  assert.equal(prefix('room', 4).split('/')[1], prefix('thumb', 4).split('/')[1]);
});

test('a design can be updated; a new rendered image replaces the old one', async () => {
  const { body } = await create(roomBody());
  const r = await request(app)
    .patch(`/api/designs/${body.id}`)
    .set('Authorization', OWNER)
    .send({ title: 'Lounge v2', surfaces: [surface('floor', 11, 20)], thumbKey: uploaded(`${prefix('thumb', 4)}b.jpg`) });
  assert.equal(r.status, 200);
  assert.equal(r.body.title, 'Lounge v2');
  assert.equal(r.body.surfaces[0].productId, 11);
  assert.deepEqual(r2.deleted, [`${prefix('thumb', 4)}a.jpg`]);

  const mode = await request(app).patch(`/api/designs/${body.id}`).set('Authorization', OWNER).send({ mode: 'PHOTO' });
  assert.equal(mode.status, 400);
  const empty = await request(app).patch(`/api/designs/${body.id}`).set('Authorization', OWNER).send({});
  assert.equal(empty.status, 400);
});

test('deleting a design deletes its photo and rendered image', async () => {
  const { body } = await create(photoBody());
  const r = await request(app).delete(`/api/designs/${body.id}`).set('Authorization', OWNER);
  assert.equal(r.status, 200);
  assert.deepEqual(r2.deleted.sort(), [`${prefix('room', 4)}p.jpg`, `${prefix('thumb', 4)}a.jpg`]);
  assert.equal(db.designs.length, 0);
});

test('share links: shared view without the photo, stable while shared, gone when revoked', async () => {
  const { body } = await create(photoBody({ surfaces: [surface('floor', 10, 14), surface('wall-0', 10, 4), surface('wall-1', 11, 6)] }));
  const s1 = await request(app).post(`/api/designs/${body.id}/share`).set('Authorization', OWNER);
  assert.equal(s1.status, 200);
  const [, tokenValue] = s1.body.shareUrl.match(/^\/visualizer\/d\/([A-Za-z0-9_-]{22})$/);
  const s2 = await request(app).post(`/api/designs/${body.id}/share`).set('Authorization', OWNER);
  assert.equal(s2.body.shareUrl, s1.body.shareUrl);

  const view = await request(app).get(`/api/shared/designs/${tokenValue}`);
  assert.equal(view.status, 200);
  assert.equal(view.headers['x-robots-tag'], 'noindex');
  assert.equal(view.body.title, 'My lounge');
  assert.equal(view.body.imageUrl, `https://r2.test/get/${prefix('thumb', 4)}a.jpg?signature=x`);
  assert.deepEqual(
    view.body.products.map((p) => [p.id, p.surfaces, p.quantityBoxes]),
    [
      [10, ['floor', 'wall-0'], 18],
      [11, ['wall-1'], 6],
    ]
  );
  const text = JSON.stringify(view.body);
  for (const secret of [`${prefix('room', 4)}p.jpg`, 'camera', 'quad', 'userId', 'photo"', '/4/']) {
    assert.ok(!text.includes(secret), secret);
  }

  const revoke = await request(app).delete(`/api/designs/${body.id}/share`).set('Authorization', OWNER);
  assert.equal(revoke.status, 200);
  const gone = await request(app).get(`/api/shared/designs/${tokenValue}`);
  assert.equal(gone.status, 404);

  const again = await request(app).post(`/api/designs/${body.id}/share`).set('Authorization', OWNER);
  assert.notEqual(again.body.shareUrl, s1.body.shareUrl);
});

test('malformed share tokens are not looked up', async () => {
  const r = await request(app).get('/api/shared/designs/abc');
  assert.equal(r.status, 404);
});

test('a large photo design body is accepted, an oversize one gets 413', async () => {
  const rle = Array.from({ length: 30000 }, (_, i) => (i % 2 ? 3 : 5));
  const ok = await create(photoBody({ camera: { ...photoBody().camera, masks: { floor: { width: 400, height: 300, rle } } } }));
  assert.equal(ok.status, 201);
  const huge = await create(photoBody({ title: 'x'.repeat(1100 * 1024) }));
  assert.equal(huge.status, 413);
});

test('the number of designs per user is capped', async () => {
  for (let i = 0; i < 100; i++) db.designs.push({ id: 1000 + i, userId: 4, surfaces: [] });
  const r = await create(roomBody());
  assert.equal(r.status, 409);
});
