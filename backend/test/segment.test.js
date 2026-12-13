const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const request = require('supertest');
const { loadApp, token } = require('./helpers');

const CUSTOMER = token(4, ['CUSTOMER']);
const PROMPTS = JSON.stringify([
  [
    [0.5, 0.9, 1],
    [0.2, 0.9, 1],
  ],
  [[0.5, 0.2, 1]],
]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

let app, segmenter, calls;

beforeEach(() => {
  delete process.env.SEGMENT_FALLBACK;
  ({ app } = loadApp());
  segmenter = require(path.join(__dirname, '..', 'src', 'services', 'segmenter.js'));
  calls = [];
});

afterEach(() => segmenter.setForTests(null));

/** A fake model: one candidate per set, the top half of a 4×2 image. */
function fake() {
  segmenter.setForTests(async (image, sets) => {
    calls.push({ image, sets });
    return {
      width: 4,
      height: 2,
      sets: sets.map(() => ({ candidates: [{ rle: [0, 4, 4], score: 0.9, stability: 0.95 }] })),
    };
  });
}

const post = (body = JPEG, type = 'image/jpeg', prompts = PROMPTS) =>
  request(app)
    .post(`/api/visualizer/segment?prompts=${encodeURIComponent(prompts)}`)
    .set('Authorization', CUSTOMER)
    .set('Content-Type', type)
    .send(body);

test('segment needs a token', async () => {
  fake();
  const r = await request(app)
    .post(`/api/visualizer/segment?prompts=${encodeURIComponent(PROMPTS)}`)
    .set('Content-Type', 'image/jpeg')
    .send(JPEG);
  assert.equal(r.status, 401);
});

test('segment answers 503 when the fallback is off', async () => {
  const r = await post();
  assert.equal(r.status, 503);
});

test('segment passes the photo and prompts to the model and returns its masks', async () => {
  fake();
  const r = await post();
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    width: 4,
    height: 2,
    sets: [
      { candidates: [{ rle: [0, 4, 4], score: 0.9, stability: 0.95 }] },
      { candidates: [{ rle: [0, 4, 4], score: 0.9, stability: 0.95 }] },
    ],
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].image.contentType, 'image/jpeg');
  assert.ok(calls[0].image.buffer.equals(JPEG));
  assert.deepEqual(calls[0].sets, JSON.parse(PROMPTS));
});

test('segment refuses other content types', async () => {
  fake();
  const r = await post(Buffer.from('{}'), 'application/json');
  assert.equal(r.status, 415);
  assert.equal(calls.length, 0);
});

test('segment refuses an empty body', async () => {
  fake();
  const r = await post(Buffer.alloc(0));
  assert.equal(r.status, 400);
});

test('segment refuses photos over 2 MB', async () => {
  fake();
  const r = await post(Buffer.alloc(2 * 1024 * 1024 + 1, 1));
  assert.equal(r.status, 413);
  assert.equal(calls.length, 0);
});

test('segment validates the prompts', async () => {
  fake();
  const bad = [
    'not json',
    '[]',
    '[[]]',
    JSON.stringify([[[0.5, 1.2, 1]]]),
    JSON.stringify([[[0.5, 0.5, 2]]]),
    JSON.stringify([[[0.5, 0.5]]]),
    // Detection sends seven sets (floor, walls and each floor seed alone); more than eight is refused.
    JSON.stringify(Array.from({ length: 9 }, () => [[0.5, 0.5, 1]])),
    JSON.stringify([Array.from({ length: 17 }, () => [0.5, 0.5, 1])]),
  ];
  for (const prompts of bad) {
    const r = await post(JPEG, 'image/jpeg', prompts);
    assert.equal(r.status, 400, prompts);
  }
  assert.equal(calls.length, 0);
});

test('segment reports an unreadable photo as 400', async () => {
  segmenter.setForTests(async () => {
    throw new segmenter.SegmentError('bad-image', 'The photo could not be read');
  });
  const r = await post();
  assert.equal(r.status, 400);
});

test('segment turns requests away when the queue is full', async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  segmenter.setForTests(async () => {
    await gate;
    return { width: 1, height: 1, sets: [{ candidates: [] }] };
  });
  const first = [post(), post(), post()].map((p) => p.then((r) => r));
  // Let the three requests reach the queue before the fourth.
  await new Promise((r) => setTimeout(r, 100));
  const fourth = await post();
  assert.equal(fourth.status, 503);
  release();
  const done = await Promise.all(first);
  assert.deepEqual(
    done.map((r) => r.status),
    [200, 200, 200]
  );
});

test('segment is limited per user', async () => {
  fake();
  let last;
  for (let i = 0; i < 21; i++) last = await post();
  assert.equal(last.status, 429);
});

test('RLE helpers match the frontend format', () => {
  assert.deepEqual(segmenter.encodeRle([1, 1, 0, 0, 1], 0, 5), [0, 2, 2, 1]);
  assert.deepEqual(segmenter.encodeRle([0, 0, 0], 0, 3), [3]);
  assert.equal(segmenter.stabilityScore([2, 0, -2, 0.5], 0, 4), 1 / 3);
});
