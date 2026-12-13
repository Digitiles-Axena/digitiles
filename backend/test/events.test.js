const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { loadApp, token } = require('./helpers');

const ADMIN = token(1, ['ADMIN']);
const PARTNER = token(2, ['PARTNER']);
const CUSTOMER = token(4, ['CUSTOMER']);
const SESSION = 'abcdefghijklmnop-1';

let app, db;

beforeEach(() => {
  ({ app, db } = loadApp());
  db.products.push(
    { id: 10, name: 'Carrara White', brand: 'Probity', widthMm: 600, lengthMm: 600 },
    { id: 11, name: 'Slate Grey', brand: 'Akij', widthMm: null, lengthMm: null },
    { id: 12, name: 'Ocean Blue', brand: 'RAK', widthMm: 300, lengthMm: 600 }
  );
  db.listings.push({ partnerId: 2, productId: 10 }, { partnerId: 2, productId: 12 }, { partnerId: 3, productId: 11 });
});

const send = (body, type = 'text/plain') =>
  request(app)
    .post('/api/visualizer/events')
    .set('Content-Type', type)
    .send(typeof body === 'string' ? body : JSON.stringify(body));

const at = (iso) => new Date(iso);
const event = (type, productId, sessionHash, createdAt = new Date()) =>
  db.events.push({ id: db.events.length + 1, type, productId, sessionHash, createdAt });

test('events are stored without any user, from text or JSON bodies', async () => {
  const r = await send({
    sessionHash: SESSION,
    events: [
      { type: 'TRY', productId: 10 },
      { type: 'try', productId: 10 }, // the same event twice in a batch counts once
      { type: 'SAVE', productId: 999 }, // unknown product: kept without a product
      { type: 'RFQ', productId: null },
    ],
  });
  assert.equal(r.status, 204);
  assert.deepEqual(
    db.events.map(({ type, productId, sessionHash }) => ({ type, productId, sessionHash })),
    [
      { type: 'TRY', productId: 10, sessionHash: SESSION },
      { type: 'SAVE', productId: null, sessionHash: SESSION },
      { type: 'RFQ', productId: null, sessionHash: SESSION },
    ]
  );
  assert.ok(db.events.every((e) => !('userId' in e)));
  const json = await send({ sessionHash: SESSION, events: [{ type: 'CART', productId: 12 }] }, 'application/json');
  assert.equal(json.status, 204);
  assert.equal(db.events.length, 4);
});

test('events are validated', async () => {
  for (const bad of [
    'not json',
    { events: [{ type: 'TRY' }] },
    { sessionHash: 'short', events: [{ type: 'TRY' }] },
    { sessionHash: SESSION, events: [] },
    { sessionHash: SESSION, events: Array.from({ length: 51 }, () => ({ type: 'TRY' })) },
    { sessionHash: SESSION, events: [{ type: 'VIEW' }] },
    { sessionHash: SESSION, events: [{ type: 'TRY', productId: -1 }] },
  ]) {
    const r = await send(bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  assert.equal(db.events.length, 0);
});

test('events are limited to 60 batches an hour per address', async () => {
  for (let i = 0; i < 60; i++) {
    assert.equal((await send({ sessionHash: SESSION, events: [{ type: 'TRY', productId: 10 }] })).status, 204);
  }
  const r = await send({ sessionHash: SESSION, events: [{ type: 'TRY', productId: 10 }] });
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers['retry-after']) > 0);
});

test('admin stats: totals, sessions that converted, top products, catalogue readiness', async () => {
  const s1 = 'session-one-aaaaaaaa';
  const s2 = 'session-two-bbbbbbbb';
  event('TRY', 10, s1);
  event('TRY', 10, s2);
  event('TRY', 12, s2);
  event('SAVE', 10, s1);
  event('SHARE', 10, s1);
  event('RFQ', 10, s1);
  event('TRY', 11, 'old-session-cccccccc', at('2020-01-01T00:00:00Z')); // outside the default 30 days
  db.assets.push({ id: 1, productId: 10, status: 'APPROVED', updatedAt: new Date() });
  db.faces.push({ id: 1, assetId: 1, index: 0 });
  db.assets.push({ id: 2, productId: 12, status: 'PENDING', updatedAt: new Date() });

  assert.equal((await request(app).get('/api/admin/visualizer/stats')).status, 401);
  assert.equal((await request(app).get('/api/admin/visualizer/stats').set('Authorization', PARTNER)).status, 403);

  const r = await request(app).get('/api/admin/visualizer/stats').set('Authorization', ADMIN);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.totals, { try: 3, save: 1, share: 1, rfq: 1, cart: 0 });
  assert.equal(r.body.sessions, 2);
  assert.equal(r.body.convertingSessions, 1);
  assert.deepEqual(r.body.products, [
    { productId: 10, name: 'Carrara White', brand: 'Probity', try: 2, save: 1, share: 1, rfq: 1, cart: 0 },
    { productId: 12, name: 'Ocean Blue', brand: 'RAK', try: 1, save: 0, share: 0, rfq: 0, cart: 0 },
  ]);
  assert.deepEqual(r.body.catalogue, { readyProducts: 1, pendingAssets: 1 });

  const old = await request(app)
    .get('/api/admin/visualizer/stats?from=2020-01-01&to=2020-01-31')
    .set('Authorization', ADMIN);
  assert.deepEqual(old.body.totals, { try: 1, save: 0, share: 0, rfq: 0, cart: 0 });
  assert.equal(old.body.products[0].productId, 11);
});

test('stats ranges are checked', async () => {
  for (const q of ['from=2026-02-30', 'to=yesterday', 'from=2026-05-01&to=2026-04-01', 'from=2024-01-01&to=2026-01-01']) {
    const r = await request(app).get(`/api/admin/visualizer/stats?${q}`).set('Authorization', ADMIN);
    assert.equal(r.status, 400, q);
  }
});

test('partner stats: only their own listed products, no sessions and no shares', async () => {
  event('TRY', 10, 'session-one-aaaaaaaa');
  event('CART', 10, 'session-one-aaaaaaaa');
  event('SHARE', 10, 'session-one-aaaaaaaa');
  event('TRY', 11, 'session-two-bbbbbbbb'); // another partner's product
  event('TRY', null, 'session-two-bbbbbbbb');

  assert.equal((await request(app).get('/api/partner/analytics/visualizer').set('Authorization', CUSTOMER)).status, 403);
  const r = await request(app).get('/api/partner/analytics/visualizer').set('Authorization', PARTNER);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.totals, { try: 1, save: 0, rfq: 0, cart: 1 });
  assert.deepEqual(r.body.products, [
    { productId: 10, name: 'Carrara White', brand: 'Probity', try: 1, save: 0, rfq: 0, cart: 1 },
  ]);
  assert.equal(r.body.listedProducts, 2);
  assert.equal(r.body.sessions, undefined);
  assert.equal(r.body.catalogue, undefined);
});
