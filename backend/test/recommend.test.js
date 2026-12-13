const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const request = require('supertest');
const { loadApp, token } = require('./helpers');

const CUSTOMER = token(4, ['CUSTOMER']);
const src = (rel) => path.join(__dirname, '..', 'src', rel);

let app, db, gemini, prompts;

const product = (id, extra) => ({
  id,
  categoryId: 1,
  name: `Tile ${id}`,
  brand: 'Probity',
  description: null,
  size: '600x600',
  finish: 'Matt',
  sqftPerBox: 15.5,
  referencePricePerBox: 1000,
  widthMm: null,
  lengthMm: null,
  thicknessMm: null,
  colour: null,
  pattern: null,
  surfaces: [],
  styleTags: [],
  ...extra,
});

beforeEach(() => {
  delete process.env.RECOMMEND_TEXTURES_ONLY;
  ({ app, db } = loadApp());
  db.categories.push({ id: 1, name: 'Floor Tiles' }, { id: 2, name: 'Wall Tiles' }, { id: 3, name: 'Sanitary Ware' });
  db.products.push(
    product(1, { name: 'Ivory Stone', colour: 'cream', styleTags: ['classic'] }),
    product(2, { name: 'Carrara White', colour: 'white', styleTags: ['modern', 'luxury'], referencePricePerBox: 2500 }),
    product(3, { name: 'Slate Grey', colour: 'grey', styleTags: ['industrial'] }),
    product(4, { name: 'Ocean Blue Wall', categoryId: 2, size: '300x600', colour: 'blue', styleTags: ['modern'] }),
    product(5, { name: 'Snow Wall', categoryId: 2, size: '250x400', colour: 'white' }),
    product(6, { name: 'Basin', categoryId: 3, size: '500x400' }),
    product(7, { name: 'No size floor', size: 'assorted' })
  );
  db.listings.push({ partnerId: 2, productId: 2, pricePerBox: 2200, stockBoxes: 40, availability: 'IN_STOCK' });
  gemini = require(src('services/geminiService.js'));
  gemini.isConfigured = () => false;
  prompts = [];
});

const body = (extra) => ({ roomType: 'bathroom', surfaces: ['floor', 'wall'], locale: 'en', ...extra });
const post = (b, auth = CUSTOMER) => {
  const r = request(app).post('/api/visualizer/recommend').send(b);
  return auth ? r.set('Authorization', auth) : r;
};
const ai = (answer) => {
  gemini.isConfigured = () => true;
  gemini.generateJson = async (args) => {
    prompts.push(args);
    if (answer instanceof Error) throw answer;
    return typeof answer === 'string' ? answer : JSON.stringify(answer);
  };
};

test('recommend needs a token', async () => {
  const r = await post(body(), null);
  assert.equal(r.status, 401);
});

test('recommend validates the request', async () => {
  for (const bad of [
    body({ roomType: 'garage' }),
    body({ surfaces: [] }),
    body({ surfaces: ['ceiling'] }),
    body({ style: 'gothic' }),
    body({ colours: ['pink'] }),
    body({ budgetTaka: -5 }),
    body({ text: 'x'.repeat(301) }),
    body({ alternatives: 4 }),
    body({ locale: 'fr' }),
    body({ areaSqft: { floor: 'big' } }),
  ]) {
    const r = await post(bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
});

test('without AI the rules suggest real, suitable products and explain why', async () => {
  const r = await post(body({ colours: ['white'], areaSqft: { floor: 40, wall: 120 } }));
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'rules');
  assert.equal(r.body.designs.length, 1);
  const [floor, wall] = r.body.designs[0].items;
  assert.equal(floor.surface, 'floor');
  assert.equal(floor.productId, 2); // white, and the only one in stock
  assert.equal(wall.surface, 'wall');
  assert.ok([4, 5].includes(wall.productId)); // only wall tiles: never the basin or a floor-only tile
  assert.equal(floor.reason, 'Matches white, in stock.');
  // 40 sqft × 1.1 / 15.5 → 3 boxes × 2200, plus 120 × 1.1 / 15.5 → 9 boxes × 1000
  assert.equal(r.body.designs[0].estimatedCostTaka, 3 * 2200 + 9 * 1000);
});

test('the rules give three different designs, in Bangla when asked', async () => {
  const r = await post(body({ surfaces: ['floor'], alternatives: 3, locale: 'bn', style: 'industrial' }));
  assert.equal(r.status, 200);
  assert.equal(r.body.designs.length, 3);
  const ids = r.body.designs.map((d) => d.items[0].productId);
  assert.equal(new Set(ids).size, 3);
  assert.equal(ids[0], 3); // the industrial tile first
  assert.ok(ids.every((id) => [1, 2, 3, 4, 5].includes(id)));
  assert.match(r.body.designs[0].items[0].reason, /ইন্ডাস্ট্রিয়াল/);
  assert.equal(r.body.designs[0].estimatedCostTaka, null); // no area given
});

test('a budget leaves out products that cannot fit it', async () => {
  const r = await post(body({ surfaces: ['floor'], alternatives: 3, budgetTaka: 5000, areaSqft: { floor: 40 } }));
  assert.equal(r.status, 200);
  const ids = r.body.designs.map((d) => d.items[0].productId);
  assert.ok(!ids.includes(2), 'tile 2 costs 6600 for this floor');
});

test('AI picks are used when every id is a suitable candidate', async () => {
  ai({
    designs: [
      {
        items: [
          { surface: 'floor', productId: 3, reason: 'Grey stone suits an industrial bathroom.' },
          { surface: 'wall', productId: 4, reason: 'Blue walls add calm.' },
        ],
      },
    ],
  });
  const r = await post(body({ text: 'Call me on 01712345678 or a@b.com, I like grey' }));
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'ai');
  assert.deepEqual(r.body.designs[0].items, [
    { surface: 'floor', productId: 3, reason: 'Grey stone suits an industrial bathroom.' },
    { surface: 'wall', productId: 4, reason: 'Blue walls add calm.' },
  ]);
  // The prompt carries catalogue data only: no phone number, no e-mail address, no basin.
  const sent = prompts[0].prompt;
  assert.doesNotMatch(sent, /01712345678|a@b\.com/);
  assert.match(sent, /I like grey/);
  assert.doesNotMatch(sent, /Basin/);
  assert.equal(prompts[0].timeoutMs, 10000);
});

test('AI answers are checked: made-up ids and wrong surfaces fall back to the rules', async () => {
  ai({
    designs: [
      {
        items: [
          { surface: 'floor', productId: 999, reason: 'Invented.' },
          { surface: 'wall', productId: 4, reason: 'ok' },
        ],
      },
      {
        items: [
          { surface: 'floor', productId: 4, reason: 'A wall tile on the floor.' },
          { surface: 'wall', productId: 5, reason: 'ok' },
        ],
      },
      {
        items: [
          { surface: 'floor', productId: 6, reason: 'The basin.' },
          { surface: 'wall', productId: 5, reason: 'ok' },
        ],
      },
    ],
  });
  const r = await post(body());
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'rules');
  assert.equal(r.body.designs.length, 1);
});

test('a failing or unreadable AI answer falls back to the rules', async () => {
  for (const answer of [new Error('AI request timed out'), 'not json', '{"designs":"nope"}']) {
    ai(answer);
    const r = await post(body({ surfaces: ['floor'] }));
    assert.equal(r.status, 200);
    assert.equal(r.body.source, 'rules');
    assert.equal(r.body.designs.length, 1);
  }
});

test('identical requests are answered from the cache', async () => {
  ai('```json\n{"designs":[{"items":[{"surface":"floor","productId":1,"reason":"Warm cream."}]}]}\n```');
  const first = await post(body({ surfaces: ['floor'] }));
  const second = await post(body({ surfaces: ['floor'] }));
  assert.equal(first.body.source, 'ai');
  assert.deepEqual(second.body, first.body);
  assert.equal(prompts.length, 1);
  await post(body({ surfaces: ['floor'], style: 'classic' }));
  assert.equal(prompts.length, 2);
});

test('with textures only, products without an approved texture are not suggested', async () => {
  process.env.RECOMMEND_TEXTURES_ONLY = 'true';
  const r = await post(body({ surfaces: ['floor'] }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { source: 'rules', designs: [] });
});

test('suggestions are limited to 20 an hour', async () => {
  for (let i = 0; i < 20; i++) assert.equal((await post(body({ surfaces: ['floor'] }))).status, 200);
  const r = await post(body({ surfaces: ['floor'] }));
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers['retry-after']) > 0);
});
