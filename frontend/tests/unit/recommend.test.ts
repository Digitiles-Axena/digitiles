import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecommendInput, RecommendResult } from '@/contracts';
import { rulesRecommend, surfaceCost, type RecommendCandidate } from '@/domain/recommend';
import { dispatchMock } from '@/mocks/server-dispatch';
import { getDb, resetDb } from '@/mocks/db';
import { encodeSession, SESSION_COOKIE } from '@/mocks/session';
import { defaultDesign } from '@/domain/room';
import { applyPicks, roomAreasSqft, suggestedSurfaces } from '@/components/visualizer/recommend/apply';
import type { VizProduct } from '@/components/visualizer/room/viz-products';

const cand = (id: string, over: Partial<RecommendCandidate> = {}): RecommendCandidate => ({
  id,
  text: `tile ${id}`,
  styleTags: [],
  surfaces: ['floor'],
  pricePerBox: 100_000,
  sqftPerBox: 15.5,
  inStock: false,
  texture: false,
  ...over,
});

const input = (over: Partial<RecommendInput> = {}): RecommendInput => ({
  roomType: 'bathroom',
  style: null,
  budget: null,
  areaSqft: {},
  colours: [],
  surfaces: ['floor'],
  text: '',
  alternatives: 1,
  locale: 'en',
  ...over,
});

describe('rule-based suggestions', () => {
  const list = [
    cand('a', { text: 'ivory stone cream' }),
    cand('b', { text: 'carrara white marble', styleTags: ['luxury'], inStock: true, pricePerBox: 220_000 }),
    cand('c', { text: 'slate grey', styleTags: ['industrial'] }),
    cand('w1', { text: 'ocean blue wall', surfaces: ['wall'] }),
    cand('w2', { text: 'snow white wall', surfaces: ['wall'] }),
  ];

  it('picks suitable products for each surface, ranked by colour, and explains why', () => {
    const r = rulesRecommend(list, input({ surfaces: ['floor', 'wall'], colours: ['white'] }));
    expect(r.source).toBe('rules');
    expect(r.designs).toHaveLength(1);
    expect(r.designs[0]!.items).toEqual([
      { surface: 'floor', productId: 'b', reason: 'Matches white, in stock.' },
      { surface: 'wall', productId: 'w2', reason: 'Matches white.' },
    ]);
    expect(RecommendResult.safeParse(r).success).toBe(true);
  });

  it('gives three different designs, with Bangla reasons, and reads colours from the note', () => {
    const r = rulesRecommend(list, input({ alternatives: 3, locale: 'bn', text: 'ধূসর কিছু চাই' }));
    expect(r.designs.map((d) => d.items[0]!.productId)).toEqual(['c', 'b', 'a']);
    expect(r.designs[0]!.items[0]!.reason).toBe('ধূসর রঙের সঙ্গে মেলে।');
  });

  it('estimates cost with wastage, and leaves out products over the budget', () => {
    expect(surfaceCost(list[0]!, 40)).toBe(3 * 100_000); // 40 × 1.1 / 15.5 → 3 boxes
    const r = rulesRecommend(list, input({ alternatives: 3, budget: 500_000, areaSqft: { floor: 40 } }));
    const ids = r.designs.map((d) => d.items[0]!.productId);
    expect(ids).not.toContain('b'); // 3 × 2,200 taka
    expect(r.designs[0]!.estimatedCost).toBe(300_000);
    expect(r.designs[0]!.items[0]!.reason).toBe('Fits the budget.');
  });

  it('answers with no design when a surface has no candidate', () => {
    expect(rulesRecommend([cand('a')], input({ surfaces: ['wall'] })).designs).toEqual([]);
  });
});

describe('applying a suggestion', () => {
  const vp = (id: string, w = 600, l = 600): VizProduct =>
    ({
      card: { id } as VizProduct['card'],
      widthMm: w,
      lengthMm: l,
      photo: false,
      surfaces: null,
    }) as VizProduct;

  it('puts the floor tile on the floor and the wall tile on the given walls, keeping valid patterns', () => {
    const d = defaultDesign('bathroom', 'old', 'oldwall');
    d.surfaces.floor = { ...d.surfaces.floor, pattern: 'herringbone', offsetU: 120 };
    const out = applyPicks(d, { floor: vp('f'), wall: vp('w', 300, 600) }, ['wall-0', 'wall-2']);
    expect(out.surfaces.floor.productId).toBe('f');
    expect(out.surfaces.floor.pattern).toBe('straight'); // herringbone needs planks
    expect(out.surfaces.floor.offsetU).toBe(0);
    expect(out.surfaces['wall-0'].productId).toBe('w');
    expect(out.surfaces['wall-2'].productId).toBe('w');
    expect(out.surfaces['wall-1'].productId).toBe('oldwall');
    expect(d.surfaces.floor.productId).toBe('old');
  });

  it('measures a room as if every surface were tiled, and asks for walls in wet rooms', () => {
    const d = defaultDesign('living', null, null);
    const a = roomAreasSqft(d);
    expect(a.floor).toBeGreaterThan(50);
    expect(a.wall).toBeGreaterThan(a.floor);
    expect(suggestedSurfaces('bathroom')).toEqual(['floor', 'wall']);
    expect(suggestedSurfaces('bedroom')).toEqual(['floor']);
  });
});

describe('mock suggestions API', () => {
  beforeEach(() => resetDb());

  const call = async (userId: string | null, body: unknown) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (userId) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(encodeSession(userId))}`;
    const res = await dispatchMock(
      new Request('http://localhost/mock-api/v1/visualizer/recommend', {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };

  it('needs sign-in and a valid request', async () => {
    expect((await call(null, input())).status).toBe(401);
    expect((await call('u-customer', { ...input(), surfaces: [] })).status).toBe(422);
  });

  it('suggests published floor and wall tiles from the catalogue, by rules', async () => {
    const r = await call(
      'u-customer',
      input({ surfaces: ['floor', 'wall'], alternatives: 3, colours: ['white'] }),
    );
    expect(r.status).toBe(200);
    const result = RecommendResult.parse(r.body);
    expect(result.source).toBe('rules');
    expect(result.designs).toHaveLength(3);
    const db = getDb();
    for (const d of result.designs) {
      const [floor, wall] = d.items;
      expect(db.products.find((p) => p.id === floor!.productId)?.categoryId).toBe('c-floor');
      expect(db.products.find((p) => p.id === wall!.productId)?.categoryId).toBe('c-wall');
    }
    expect(db.products.find((p) => p.id === result.designs[0]!.items[0]!.productId)?.colour).toBe('white');
  });
});

describe('live suggestions mapping', () => {
  const calls: { url: string; body: unknown }[] = [];
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    calls.length = 0;
  });

  it('sends taka and receives paisa and string ids', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', 'http://localhost:5000/');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
        return new Response(
          JSON.stringify({
            source: 'ai',
            designs: [
              { items: [{ surface: 'floor', productId: 7, reason: 'Warm.' }], estimatedCostTaka: 6600.5 },
            ],
          }),
          { status: 200 },
        );
      }),
    );
    const { setToken } = await import('@/services/real/token');
    setToken('t');
    const { realVisualizer } = await import('@/services/real/visualizer');
    const r = await realVisualizer.recommend(input({ budget: 1_500_000, areaSqft: { floor: 40 } }));
    expect(calls[0]!.url).toBe('http://localhost:5000/api/visualizer/recommend');
    expect(calls[0]!.body).toMatchObject({
      budgetTaka: 15000,
      areaSqft: { floor: 40 },
      roomType: 'bathroom',
    });
    expect(calls[0]!.body).not.toHaveProperty('budget');
    expect(r).toEqual({
      source: 'ai',
      designs: [{ items: [{ surface: 'floor', productId: '7', reason: 'Warm.' }], estimatedCost: 660050 }],
    });
  });
});
