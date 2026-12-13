const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const request = require('supertest');
const { loadApp, token } = require('./helpers');

const CUSTOMER = token(4, ['CUSTOMER']);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

let app, segmenter, calls;

beforeEach(() => {
  delete process.env.SEGMENT_FALLBACK;
  ({ app } = loadApp());
  segmenter = require(path.join(__dirname, '..', 'src', 'services', 'segmenter.js'));
  calls = [];
});

afterEach(() => {
  segmenter.setForTests(null);
  segmenter.setDepthForTests(null);
});

/** A fake model: a 2×1 depth map, packed as the real one is. */
function fake() {
  segmenter.setDepthForTests(async (image) => {
    calls.push(image);
    return segmenter.packDepth(2, 1, [1, 3]);
  });
}

const post = (body = JPEG, type = 'image/jpeg') =>
  request(app).post('/api/visualizer/depth').set('Authorization', CUSTOMER).set('Content-Type', type).send(body);

test('depth needs a token', async () => {
  fake();
  const r = await request(app).post('/api/visualizer/depth').set('Content-Type', 'image/jpeg').send(JPEG);
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});

test('depth answers 503 when the fallback is off', async () => {
  const r = await post();
  assert.equal(r.status, 503);
});

test('depth passes the photo to the model and returns the packed map', async () => {
  fake();
  const r = await post();
  assert.equal(r.status, 200);
  assert.equal(r.body.width, 2);
  assert.equal(r.body.height, 1);
  const values = Buffer.from(r.body.data, 'base64');
  assert.deepEqual([values.readUInt16LE(0), values.readUInt16LE(2)], [0, 65535]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].contentType, 'image/jpeg');
  assert.ok(calls[0].buffer.equals(JPEG));
});

test('depth refuses other content types, empty bodies and photos over 2 MB', async () => {
  fake();
  assert.equal((await post(Buffer.from('{}'), 'application/json')).status, 415);
  assert.equal((await post(Buffer.alloc(0))).status, 400);
  assert.equal((await post(Buffer.alloc(2 * 1024 * 1024 + 1, 1))).status, 413);
  assert.equal(calls.length, 0);
});

test('depth reports an unreadable photo as 400 and a model failure as 500', async () => {
  segmenter.setDepthForTests(async () => {
    throw new segmenter.SegmentError('bad-image', 'The photo could not be read');
  });
  assert.equal((await post()).status, 400);
  segmenter.setDepthForTests(async () => {
    throw new Error('model broke');
  });
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal((await post()).status, 500);
  } finally {
    console.error = original;
  }
});

test('depth shares the one-photo queue with detection', async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  segmenter.setForTests(async () => {
    await gate;
    return { width: 1, height: 1, sets: [{ candidates: [] }] };
  });
  const seg = () =>
    request(app)
      .post(`/api/visualizer/segment?prompts=${encodeURIComponent('[[[0.5,0.5,1]]]')}`)
      .set('Authorization', CUSTOMER)
      .set('Content-Type', 'image/jpeg')
      .send(JPEG)
      .then((r) => r);
  const first = [seg(), seg(), seg()];
  await new Promise((r) => setTimeout(r, 100));
  fake();
  const r = await post();
  assert.equal(r.status, 503);
  assert.equal(calls.length, 0);
  release();
  await Promise.all(first);
});

test('depth is limited per user', async () => {
  fake();
  let last;
  for (let i = 0; i < 21; i++) last = await post();
  assert.equal(last.status, 429);
});

test('packDepth averages down to the long side and spans 0..65535', () => {
  const values = Array.from({ length: 400 * 300 }, (_, i) => Math.floor(i / 400)); // depth grows down the rows
  const p = segmenter.packDepth(400, 300, values, 40);
  assert.equal(p.width, 40);
  assert.equal(p.height, 30);
  const buf = Buffer.from(p.data, 'base64');
  assert.equal(buf.length, 40 * 30 * 2);
  assert.equal(buf.readUInt16LE(0), 0);
  assert.equal(buf.readUInt16LE((40 * 30 - 1) * 2), 65535);
  // Each row is level.
  assert.equal(buf.readUInt16LE(2 * 40 * 10), buf.readUInt16LE(2 * (40 * 10 + 39)));
  // A flat map packs to zeros instead of dividing by zero.
  assert.equal(Buffer.from(segmenter.packDepth(2, 2, [5, 5, 5, 5]).data, 'base64').readUInt16LE(0), 0);
});
