import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/messages/en.json';
import { PartnerVizStats, VizStats, type ProductCard as Card } from '@/contracts';
import { dispatchMock } from '@/mocks/server-dispatch';
import { getDb, resetDb } from '@/mocks/db';
import { encodeSession, SESSION_COOKIE } from '@/mocks/session';
import { _resetVizEvents, flushVizEvents, sessionHash, trackViz } from '@/lib/viz-events';
import { canVisualize } from '@/components/visualizer/entry/view-in-room';
import { lastDays } from '@/components/visualizer/stats/viz-stats-view';
import { ProductCard } from '@/components/domain/product-card';

vi.mock('@/mocks/browser', () => ({ worker: { start: async () => undefined } }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...p}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: () => undefined }),
}));

const sent: { url: string; init: RequestInit }[] = [];
const bodies = () => sent.map((s) => JSON.parse(String(s.init.body)));

describe('visualizer event tracker', () => {
  beforeEach(() => {
    sent.length = 0;
    window.sessionStorage.clear();
    _resetVizEvents();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        sent.push({ url: String(url), init: init! });
        return new Response(null, { status: 204 });
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true });
  });

  it('sends each event once per session, as text, with a random session id and no user', () => {
    trackViz('TRY', ['p1', 'p2', 'p1', null]);
    trackViz('TRY', ['p1']);
    trackViz('SAVE', ['p1']);
    flushVizEvents();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe('/mock-api/v1/visualizer/events');
    expect(sent[0]!.init).toMatchObject({
      method: 'POST',
      keepalive: true,
      credentials: 'omit',
      headers: { 'Content-Type': 'text/plain' },
    });
    const [body] = bodies();
    expect(body.sessionHash).toBe(sessionHash());
    expect(body.sessionHash).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(body.events).toEqual([
      { type: 'TRY', productId: 'p1' },
      { type: 'TRY', productId: 'p2' },
      { type: 'SAVE', productId: 'p1' },
    ]);
    expect(Object.keys(body).sort()).toEqual(['events', 'sessionHash']);

    trackViz('TRY', ['p1', 'p2']); // already sent in this session
    flushVizEvents();
    expect(sent).toHaveLength(1);
  });

  it('sends nothing when the browser asks not to be tracked', () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    trackViz('TRY', ['p1']);
    flushVizEvents();
    expect(sent).toHaveLength(0);
  });

  it('sends after a short wait without an explicit flush', async () => {
    vi.useFakeTimers();
    trackViz('RFQ', ['p9']);
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(bodies()[0].events).toEqual([{ type: 'RFQ', productId: 'p9' }]);
    vi.useRealTimers();
  });
});

describe('mock analytics API', () => {
  beforeEach(() => resetDb());
  const call = async (method: string, path: string, user: string | null, body?: unknown) => {
    const headers: Record<string, string> = { 'content-type': 'text/plain' };
    if (user) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(encodeSession(user))}`;
    const res = await dispatchMock(
      new Request(`http://localhost/mock-api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };

  it('stores events without a user and counts them for admins and the owning partner', async () => {
    getDb().vizEvents = [];
    const r = await call('POST', '/visualizer/events', null, {
      sessionHash: 'test-session-000001',
      events: [
        { type: 'TRY', productId: 'pr-alpine' },
        { type: 'RFQ', productId: 'pr-alpine' },
        { type: 'TRY', productId: 'nope' },
      ],
    });
    expect(r.status).toBe(204);
    expect(getDb().vizEvents.map((e) => e.productId)).toEqual(['pr-alpine', 'pr-alpine', null]);
    expect(Object.keys(getDb().vizEvents[0]!).sort()).toEqual([
      'createdAt',
      'productId',
      'sessionHash',
      'type',
    ]);

    const range = lastDays(7);
    const q = `?from=${range.from}&to=${range.to}`;
    expect((await call('GET', `/admin/visualizer/stats${q}`, 'u-customer')).status).toBe(403);
    const admin = VizStats.parse((await call('GET', `/admin/visualizer/stats${q}`, 'u-admin')).body);
    expect(admin.totals).toEqual({ try: 2, save: 0, share: 0, rfq: 1, cart: 0 });
    expect(admin.sessions).toBe(1);
    expect(admin.convertingSessions).toBe(1);
    expect(admin.products[0]).toMatchObject({ productId: 'pr-alpine', try: 1, rfq: 1 });

    const owner = getDb().products.find((p) => p.id === 'pr-alpine')!.partnerId;
    const partnerUser = getDb().users.find((u) =>
      u.roles.some((m) => m.role === 'partner' && m.status === 'approved' && m.profileId === owner),
    )!;
    const partner = PartnerVizStats.parse(
      (await call('GET', `/partner/analytics/visualizer${q}`, partnerUser.id)).body,
    );
    expect(partner.totals).toEqual({ try: 1, save: 0, rfq: 1, cart: 0 });
    expect(partner.products.map((p) => p.productId)).toEqual(['pr-alpine']);
    expect(partner).not.toHaveProperty('sessions');
  });

  it('rejects bad events and bad ranges', async () => {
    expect((await call('POST', '/visualizer/events', null, { sessionHash: 'x', events: [] })).status).toBe(
      422,
    );
    expect((await call('GET', '/admin/visualizer/stats?from=2026-13-01', 'u-admin')).status).toBe(422);
  });

  it('the demo starts with some activity', () => {
    expect(getDb().vizEvents.length).toBeGreaterThan(20);
  });
});

describe('ways into the visualizer', () => {
  const card = (over: Partial<Card> = {}): Card => ({
    id: 'pr-x',
    slug: 'x',
    name: { bn: 'টাইল', en: 'Test tile' },
    brand: 'RAK',
    categoryId: 'c-floor',
    size: '600x600 mm',
    pricePerBox: 100_000,
    vatRateBps: 1500,
    unit: 'box',
    coveragePerBoxSqft: 15.5,
    inStock: true,
    sellerVerified: true,
    sellerName: 'Shop',
    swatch: { base: '#fff', accent: '#eee', pattern: 'plain' },
    rating: 4.5,
    visualizer: null,
    ...over,
  });
  const texture = {
    assetId: 'a1',
    widthMm: 600,
    lengthMm: 600,
    thicknessMm: null,
    surfaces: ['floor' as const],
    finish: 'glossy',
    roughness: null,
    allowRotation: true,
    faces: [{ url: 'https://t/x.webp', width: 1024, height: 1024 }],
  };

  it('offers the visualizer for tiles with a size or a texture, not for other products', () => {
    expect(canVisualize(card(), 'floor-tiles')).toBe(true);
    expect(canVisualize(card({ size: '50 kg' }), 'cement-mortar')).toBe(false);
    expect(canVisualize(card({ size: '500x400' }), 'sanitary-ware')).toBe(false); // a basin is not a tile
    expect(canVisualize(card({ visualizer: texture }), 'anything')).toBe(true);
    expect(canVisualize(undefined, 'floor-tiles')).toBe(false);
  });

  it('a product card links into the visualizer only with a real texture', () => {
    const wrap = (c: Card) =>
      render(
        <QueryClientProvider client={new QueryClient()}>
          <NextIntlClientProvider locale="en" messages={en}>
            <ProductCard p={c} />
          </NextIntlClientProvider>
        </QueryClientProvider>,
      );
    wrap(card());
    expect(screen.queryByTestId('card-view-in-room')).toBeNull();
    cleanup();
    wrap(card({ visualizer: texture }));
    const link = screen.getByTestId('card-view-in-room');
    expect(link.getAttribute('href')).toBe('/visualizer?product=pr-x');
    expect(link.getAttribute('aria-label')).toBe('View Test tile in your room');
    cleanup();
  });

  it('stats periods include today', () => {
    expect(lastDays(7, new Date(2026, 11, 13))).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(lastDays(30, new Date(2026, 2, 1))).toEqual({ from: '2026-01-31', to: '2026-03-01' });
  });
});

describe('live analytics mapping', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('events go to the backend with numeric product ids; stats come back with string ids', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', 'http://localhost:5000/');
    vi.stubEnv('NEXT_PUBLIC_REAL_AREAS', 'auth,catalog,visualizer');
    const calls: { url: string; body?: string }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(url), body: init?.body ? String(init.body) : undefined });
        if (String(url).includes('/events')) return new Response(null, { status: 204 });
        return new Response(
          JSON.stringify({
            from: '2026-12-07T00:00:00.000Z',
            to: '2026-12-13T23:59:59.999Z',
            totals: { try: 2, save: 1, rfq: 0, cart: 0 },
            products: [{ productId: 42, name: 'Carrara', brand: null, try: 2, save: 1, rfq: 0, cart: 0 }],
            listedProducts: 3,
          }),
          { status: 200 },
        );
      }),
    );
    window.sessionStorage.clear();
    const ev = await import('@/lib/viz-events');
    ev.trackViz('TRY', ['42', 'pr-not-live']);
    ev.flushVizEvents();
    expect(calls[0]!.url).toBe('http://localhost:5000/api/visualizer/events');
    expect(JSON.parse(calls[0]!.body!).events).toEqual([
      { type: 'TRY', productId: 42 },
      { type: 'TRY', productId: null },
    ]);
    const { setToken } = await import('@/services/real/token');
    setToken('t');
    const { realVisualizer } = await import('@/services/real/visualizer');
    const r = await realVisualizer.partnerStats({ from: '2026-12-07', to: '2026-12-13' });
    expect(calls[1]!.url).toBe(
      'http://localhost:5000/api/partner/analytics/visualizer?from=2026-12-07&to=2026-12-13',
    );
    expect(r.products[0]!.productId).toBe('42');
    expect(PartnerVizStats.parse(r).listedProducts).toBe(3);
  });
});
