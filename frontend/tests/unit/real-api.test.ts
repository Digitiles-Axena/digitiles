import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductCard, ProductDetail, Session } from '@/contracts';
import { ProductList } from '@/services/catalog';
import {
  categoryNameFor,
  mapCategory,
  mapProductCard,
  mapProductDetail,
  mapRoles,
  mapSession,
  toBackendRole,
  toPaisa,
  toTaka,
} from '@/services/real/mappers';
import { mapBackendError } from '@/services/real/http';
import { BackendProduct, BackendProductPage } from '@/services/real/schemas';

// A product exactly as documented in documentation/api.md
const docProduct = {
  id: 1,
  categoryId: 1,
  name: 'Urban Cemento Matt Floor Tile',
  description: null,
  sku: null,
  brand: 'Akij',
  size: '600x600mm',
  finish: 'Matt',
  sqftPerBox: null,
  imageUrl: null,
  createdAt: '2026-12-09T02:07:47.124Z',
  updatedAt: '2026-12-09T02:04:20.769Z',
  category: { id: 1, name: 'Floor Tiles', description: 'Tiles for floors, indoor and outdoor' },
  listings: [
    { id: 1, pricePerBox: 1302.5, availability: 'IN_STOCK', partner: { id: 1, username: 'testuser' } },
    { id: 2, pricePerBox: 1500, availability: 'OUT_OF_STOCK', partner: { id: 2, username: 'other' } },
  ],
  lowestPrice: 1302.5,
};
const noPrice = { ...docProduct, id: 2, listings: [], lowestPrice: null, brand: null, size: null };

const jwt = (payload: object) => `x.${btoa(JSON.stringify(payload))}.y`;

describe('money', () => {
  it('converts taka <-> paisa without float drift', () => {
    expect(toPaisa(1302.5)).toBe(130250);
    expect(toPaisa(19.99)).toBe(1999);
    expect(toTaka(130250)).toBe(1302.5);
  });
});

describe('roles and session', () => {
  it('maps backend roles to frontend roles, admin first, customer last', () => {
    const r = mapRoles(['CUSTOMER', 'PARTNER', 'ADMIN']);
    expect(r.map((x) => x.role)).toEqual(['admin', 'partner', 'customer']);
    expect(r.every((x) => x.status === 'approved')).toBe(true);
  });
  it('treats LOGISTICS as a transport partner', () => {
    expect(mapRoles(['LOGISTICS'])).toEqual([{ role: 'partner', status: 'approved', subtype: 'transport' }]);
    expect(toBackendRole('partner', 'transport')).toBe('LOGISTICS');
    expect(toBackendRole('partner', 'dealer')).toBe('PARTNER');
    expect(toBackendRole('professional')).toBe('PROFESSIONAL');
    expect(toBackendRole('customer')).toBeNull();
  });
  it('builds a valid frontend Session with the token expiry', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const { session, redirectTo } = mapSession(
      { id: 7, username: 'tanzim', email: 't@x.com', roles: ['CUSTOMER', 'PARTNER'] },
      jwt({ sub: 7, exp }),
    );
    expect(Session.safeParse(session).success).toBe(true);
    expect(session.user.id).toBe('7');
    expect(new Date(session.expiresAt).getTime()).toBe(exp * 1000);
    expect(session.workspaces).toEqual(['partner', 'customer']);
    expect(redirectTo).toBe('/partner');
  });
});

describe('error mapping', () => {
  it.each([
    [400, 'VALIDATION'],
    [401, 'UNAUTHENTICATED'],
    [403, 'PERMISSION_DENIED'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [429, 'RATE_LIMITED'],
    [500, 'SERVER_ERROR'],
  ])('maps %i to %s and keeps the backend text', (status, code) => {
    const e = mapBackendError(status, { error: 'Backend says no' }, false);
    expect(e.code).toBe(code);
    expect(e.status).toBe(status);
    expect(e.text.en).toBe('Backend says no');
    expect(e.text.bn.length).toBeGreaterThan(0);
  });
  it('reports an expired session on 401 when a token was sent', () => {
    expect(mapBackendError(401, { error: 'Invalid or expired token' }, true).code).toBe('SESSION_EXPIRED');
  });
  it('survives a non-JSON error body', () => {
    expect(mapBackendError(502, null, false).text.en).toBe('Something went wrong.');
  });
});

describe('catalog mapping', () => {
  it('parses the documented backend payload', () => {
    expect(BackendProduct.safeParse(docProduct).success).toBe(true);
    expect(BackendProduct.safeParse(noPrice).success).toBe(true);
    expect(
      BackendProductPage.safeParse({ items: [docProduct], page: 1, limit: 20, total: 1, totalPages: 1 })
        .success,
    ).toBe(true);
  });
  it('maps a product to a valid ProductCard with paisa pricing', () => {
    const card = mapProductCard(BackendProduct.parse(docProduct));
    expect(ProductCard.safeParse(card).success).toBe(true);
    expect(card.pricePerBox).toBe(130250);
    expect(card.inStock).toBe(true);
    expect(card.sellerName).toBe('testuser');
    expect(card.slug).toBe('1');
  });
  it('keeps products without dealer listings: price 0, not in stock, no seller', () => {
    const card = mapProductCard(BackendProduct.parse(noPrice));
    expect(ProductCard.safeParse(card).success).toBe(true);
    expect(card.pricePerBox).toBe(0);
    expect(card.inStock).toBe(false);
    expect(card.sellerName).toBe('');
  });
  it('maps a product to a valid ProductDetail with cheapest-first offers', () => {
    const p = BackendProduct.parse(docProduct);
    const d = mapProductDetail(p, mapCategory(p.category!), []);
    expect(ProductDetail.safeParse(d).success).toBe(true);
    expect(d.offers.map((o) => o.pricePerBox)).toEqual([130250, 150000]);
    expect(d.partner.name).toBe('testuser');
  });
  it('resolves a category slug, id or name to the backend category name', () => {
    const cats = [
      { id: 1, name: 'Floor Tiles' },
      { id: 4, name: 'Adhesive & Grout' },
    ];
    expect(categoryNameFor('floor-tiles', cats)).toBe('Floor Tiles');
    expect(categoryNameFor('4', cats)).toBe('Adhesive & Grout');
    expect(categoryNameFor('adhesive-and-grout', cats)).toBe('Adhesive & Grout');
    expect(categoryNameFor('nope', cats)).toBeUndefined();
    expect(mapCategory(cats[1]!).group).toBe('adhesive');
  });
});

// ── services against a stubbed backend
const calls: Array<{ url: string; init?: RequestInit }> = [];
const respond = (routes: Record<string, (init?: RequestInit) => { status?: number; body: unknown }>) =>
  vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (!key) return new Response(JSON.stringify({ error: `no route ${url}` }), { status: 500 });
    const r = routes[key]!(init);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  });

async function load() {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', 'http://localhost:5000/');
  const [auth, catalog, tok] = await Promise.all([
    import('@/services/auth'),
    import('@/services/catalog'),
    import('@/services/real/token'),
  ]);
  return {
    authService: auth.authService,
    meService: auth.meService,
    catalogService: catalog.catalogService,
    tok,
  };
}

describe('real services', () => {
  beforeEach(() => {
    calls.length = 0;
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('logs in with email, stores the token and sends it as a Bearer header afterwards', async () => {
    const token = jwt({ sub: 1, exp: Math.floor(Date.now() / 1000) + 600 });
    vi.stubGlobal(
      'fetch',
      respond({
        '/api/auth/login': () => ({
          body: { token, user: { id: 1, username: 'a', email: 'a@x.com', roles: ['CUSTOMER'] } },
        }),
        '/api/auth/me': () => ({ body: { id: 1, username: 'a', email: 'a@x.com', roles: ['CUSTOMER'] } }),
      }),
    );
    const { authService, tok } = await load();
    const r = await authService.login('a@x.com', 'password123');
    expect(r.redirectTo).toBe('/account');
    expect(JSON.parse(String(calls[0]!.init!.body))).toEqual({ email: 'a@x.com', password: 'password123' });
    expect(calls[0]!.url).toBe('http://localhost:5000/api/auth/login');
    expect(tok.getToken()).toBe(token);

    const s = await authService.session();
    expect(s.session?.user.email).toBe('a@x.com');
    expect((calls[1]!.init!.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`);

    await authService.logout();
    expect(tok.getToken()).toBeNull();
    expect((await authService.session()).session).toBeNull();
  });

  it('rejects a phone number at login with a validation error and no network call', async () => {
    vi.stubGlobal('fetch', respond({}));
    const { authService } = await load();
    await expect(authService.login('01712345678', 'password123')).rejects.toMatchObject({
      code: 'VALIDATION',
    });
    expect(calls).toHaveLength(0);
  });

  it('turns a 401 from /auth/me into a signed-out session and clears the token', async () => {
    vi.stubGlobal(
      'fetch',
      respond({ '/api/auth/me': () => ({ status: 401, body: { error: 'Invalid or expired token' } }) }),
    );
    const { authService, tok } = await load();
    tok.setToken('stale');
    expect((await authService.session()).session).toBeNull();
    expect(tok.getToken()).toBeNull();
  });

  it('registers a partner as a customer, then files the PARTNER role application', async () => {
    const token = jwt({ sub: 3, exp: Math.floor(Date.now() / 1000) + 600 });
    vi.stubGlobal(
      'fetch',
      respond({
        '/api/auth/register': () => ({
          status: 201,
          body: { token, user: { id: 3, username: 'shop', email: 's@x.com', roles: ['CUSTOMER'] } },
        }),
        '/api/role-applications': () => ({
          status: 201,
          body: { id: 9, role: 'PARTNER', status: 'PENDING' },
        }),
      }),
    );
    const { authService } = await load();
    const r = await authService.register({
      role: 'partner',
      subtype: 'dealer',
      name: 'shop',
      identifier: 's@x.com',
      password: 'password123',
      district: 'Dhaka',
    });
    expect(r.verified).toBe(true);
    expect(r.redirectTo).toBe('/account');
    expect(JSON.parse(String(calls[0]!.init!.body))).toEqual({
      username: 'shop',
      email: 's@x.com',
      password: 'password123',
    });
    expect(JSON.parse(String(calls[1]!.init!.body)).role).toBe('PARTNER');
    expect((calls[1]!.init!.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`);
  });

  it('lists products: resolves the category slug to a name, sends taka prices, validates against ProductList', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        '/api/categories': () => ({ body: [{ id: 1, name: 'Floor Tiles', description: null }] }),
        '/api/products': () => ({
          body: { items: [docProduct, noPrice], page: 1, limit: 20, total: 2, totalPages: 1 },
        }),
      }),
    );
    const { catalogService } = await load();
    const list = await catalogService.products({ category: 'floor-tiles', priceMin: 100000, q: 'tile' });
    expect(ProductList.safeParse(list).success).toBe(true);
    expect(list.total).toBe(2);
    expect(list.items[0]!.pricePerBox).toBe(130250);
    const url = new URL(calls.find((c) => c.url.includes('/api/products'))!.url);
    expect(url.searchParams.get('category')).toBe('Floor Tiles');
    expect(url.searchParams.get('minPrice')).toBe('1000');
    expect(url.searchParams.get('q')).toBe('tile');
    expect(url.searchParams.get('limit')).toBe('20');
    expect(list.facets.brands).toEqual([{ value: 'Akij', count: 1 }]);
  });

  it('returns an empty page for an unknown category without hitting /products', async () => {
    vi.stubGlobal(
      'fetch',
      respond({ '/api/categories': () => ({ body: [{ id: 1, name: 'Floor Tiles' }] }) }),
    );
    const { catalogService } = await load();
    const list = await catalogService.products({ category: 'ghost' });
    expect(list.items).toEqual([]);
    expect(calls.some((c) => c.url.includes('/api/products'))).toBe(false);
  });

  it('applies filters the backend lacks (in stock, sort) on up to 100 products', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        '/api/products': () => ({
          body: { items: [noPrice, docProduct], page: 1, limit: 100, total: 2, totalPages: 1 },
        }),
      }),
    );
    const { catalogService } = await load();
    const list = await catalogService.products({ inStock: true, sort: 'price_asc', page: 1, pageSize: 20 });
    expect(list.items.map((i) => i.id)).toEqual(['1']);
    expect(list.total).toBe(1);
    expect(new URL(calls[0]!.url).searchParams.get('limit')).toBe('100');
  });

  it('loads a product detail by numeric slug and 404s on a bad slug', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        '/api/categories': () => ({ body: [{ id: 1, name: 'Floor Tiles', description: null }] }),
        '/api/products/1': () => ({ body: docProduct }),
        '/api/products': () => ({
          body: { items: [docProduct], page: 1, limit: 5, total: 1, totalPages: 1 },
        }),
      }),
    );
    const { catalogService } = await load();
    const d = await catalogService.product('1');
    expect(ProductDetail.safeParse(d).success).toBe(true);
    expect(d.related).toEqual([]);
    await expect(catalogService.product('not-a-number')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('reports CONTRACT_MISMATCH when the backend shape changes', async () => {
    vi.stubGlobal('fetch', respond({ '/api/categories': () => ({ body: { not: 'an array' } }) }));
    const { catalogService } = await load();
    await expect(catalogService.categories()).rejects.toMatchObject({ code: 'CONTRACT_MISMATCH' });
  });

  it('maps role applications both ways', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        '/api/role-applications/mine': () => ({
          body: [
            {
              id: 1,
              role: 'LOGISTICS',
              status: 'APPROVED',
              note: 'fleet',
              appliedAt: '2026-12-06T17:00:00.000Z',
              reviewedAt: '2026-12-06T17:10:00.000Z',
            },
          ],
        }),
      }),
    );
    const { meService } = await load();
    const r = await meService.applications();
    expect(r.items[0]).toMatchObject({ id: '1', role: 'partner', subtype: 'transport', status: 'approved' });
    expect(r.items[0]!.decisions).toHaveLength(1);
  });

  it('admin queue: "all" merges every status, needs_info sends nothing, kind is derived', async () => {
    const user = (id: number) => ({ id, username: `u${id}`, email: `u${id}@x.com` });
    const rows: Record<string, unknown[]> = {
      PENDING: [
        { id: 3, user: user(1), role: 'PROFESSIONAL', status: 'PENDING', appliedAt: '2026-12-03T00:00:00.000Z' },
        { id: 4, user: user(2), role: 'PARTNER', status: 'PENDING', appliedAt: '2026-12-04T00:00:00.000Z' },
      ],
      APPROVED: [
        { id: 1, user: user(1), role: 'PARTNER', status: 'APPROVED', appliedAt: '2026-12-01T00:00:00.000Z' },
      ],
      REJECTED: [
        { id: 2, user: user(2), role: 'PARTNER', status: 'REJECTED', appliedAt: '2026-12-02T00:00:00.000Z' },
      ],
    };
    // Route by the status query parameter.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        calls.push({ url: String(input), init });
        return new Response(JSON.stringify(rows[url.searchParams.get('status') ?? ''] ?? []), { status: 200 });
      }),
    );
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', 'http://localhost:5000');
    const { adminService } = await import('@/services/admin');

    // "All" tab: no status → every application, oldest first.
    const all = await adminService.applications({});
    expect(all.items.map((a) => [a.id, a.status, a.kind])).toEqual([
      ['1', 'approved', 'initial'],
      ['2', 'rejected', 'initial'],
      ['3', 'pending', 'extension'], // user 1 already had an approved application
      ['4', 'pending', 'initial'], // user 2's earlier one was rejected
    ]);

    // Status filter still works.
    const pending = await adminService.applications({ status: 'pending' });
    expect(pending.items.map((a) => a.id)).toEqual(['3', '4']);

    // kind splits the verification and role-application pages.
    const initial = await adminService.applications({ status: 'pending', kind: 'initial' });
    expect(initial.items.map((a) => a.id)).toEqual(['4']);
    const extension = await adminService.applications({ kind: 'extension' });
    expect(extension.items.map((a) => a.id)).toEqual(['3']);

    // needs_info has no backend status: empty, and no request is made.
    calls.length = 0;
    const needsInfo = await adminService.applications({ status: 'needs_info' });
    expect(needsInfo.items).toEqual([]);
    expect(calls).toHaveLength(0);

    // A single application carries its derived kind too.
    expect((await adminService.application('3')).kind).toBe('extension');
    await expect(adminService.application('99')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('shows dealer listings as partner products (listing id, paisa price, stock from availability)', async () => {
    vi.stubGlobal(
      'fetch',
      respond({
        '/api/partner/listings': () => ({
          body: [
            {
              id: 5,
              productId: 1,
              pricePerBox: 1302.5,
              availability: 'IN_STOCK',
              updatedAt: '2026-12-09T03:00:00.000Z',
              product: {
                id: 1,
                name: 'Urban Cemento',
                brand: 'Akij',
                size: '600x600 mm',
                finish: 'Matt',
                sqftPerBox: 15.5,
              },
            },
            {
              id: 6,
              productId: 2,
              pricePerBox: 900,
              availability: 'OUT_OF_STOCK',
              updatedAt: '2026-12-09T03:00:00.000Z',
              product: { id: 2, name: 'Wall tile' },
            },
          ],
        }),
      }),
    );
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', 'http://localhost:5000');
    const { partnerService } = await import('@/services/partner');
    const all = await partnerService.products();
    expect(all.items.map((p) => [p.id, p.status, p.stock])).toEqual([
      ['5', 'published', 1],
      ['6', 'unpublished', 0],
    ]);
    expect(all.items[0]!.variants[0]!.pricePerBox).toBe(130250);
    const published = await partnerService.products('published');
    expect(published.total).toBe(1);
  });

  it('calculator: posts the tile request to the backend and parses its answer', async () => {
    const answer = {
      areaSqft: 490,
      wastagePercent: 6,
      totalSqftNeeded: 519.4,
      boxesNeeded: 34,
      totalSqftPurchased: 527,
      tilesNeeded: 136,
    };
    vi.stubGlobal('fetch', respond({ '/api/calculator/tiles': () => ({ body: answer }) }));
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', 'http://localhost:5000');
    const { calculatorService } = await import('@/services/calculator');
    expect(calculatorService.live()).toBe(true);

    const req = { areaSqft: 490, sqftPerBox: 15.5, wastagePercent: 6, tilesPerBox: 4 };
    await expect(calculatorService.tiles(req)).resolves.toEqual(answer);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('http://localhost:5000/api/calculator/tiles');
    expect(calls[0]!.init!.method).toBe('POST');
    expect(JSON.parse(String(calls[0]!.init!.body))).toEqual(req);
    // Public endpoint: no token stored, so no Authorization header.
    expect((calls[0]!.init!.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('calculator: a backend 400 becomes VALIDATION and a changed shape becomes CONTRACT_MISMATCH', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', 'http://localhost:5000');
    const { calculatorService } = await import('@/services/calculator');
    const req = { areaSqft: 490, sqftPerBox: 15.5, wastagePercent: 6, tilesPerBox: 4 };

    vi.stubGlobal(
      'fetch',
      respond({
        '/api/calculator/tiles': () => ({ status: 400, body: { error: 'sqftPerBox must be a positive number' } }),
      }),
    );
    await expect(calculatorService.tiles(req)).rejects.toMatchObject({
      code: 'VALIDATION',
      text: { en: 'sqftPerBox must be a positive number' },
    });

    vi.stubGlobal('fetch', respond({ '/api/calculator/tiles': () => ({ body: { boxes: 34 } }) }));
    await expect(calculatorService.tiles(req)).rejects.toMatchObject({ code: 'CONTRACT_MISMATCH' });
  });

  it('keeps using the mocks when no backend URL is configured', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', '');
    const { isReal } = await import('@/services/real/config');
    expect(isReal('auth')).toBe(false);
    expect(isReal('catalog')).toBe(false);
    expect(isReal('calculator')).toBe(false);
  });
});
