import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Must be set before the app modules are imported: the real-API switch reads it at load time.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_REAL_API_URL = 'http://localhost:5000';
});

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/messages/en.json';
import { LiveListings } from '@/components/partner/live-listings';
import { LiveCatalogManager } from '@/components/admin/live-catalog-manager';
import { categoryPatch, listingPatch, productPatch, productToForm } from '@/services/real/patches';
import { BackendProduct } from '@/services/real/schemas';
import { setToken } from '@/services/real/token';

// providers.tsx boots the MSW service worker on import; there is no browser here.
vi.mock('@/mocks/browser', () => ({ worker: { start: async () => undefined } }));

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...p}>
      {children}
    </a>
  ),
}));

const product = BackendProduct.parse({
  id: 1,
  categoryId: 1,
  name: 'Urban Cemento',
  description: null,
  sku: 'UC-1',
  brand: 'Akij',
  size: '600x600 mm',
  finish: 'Matt',
  sqftPerBox: 15.5,
  category: { id: 1, name: 'Floor Tiles', description: null },
  listings: [{ id: 5, pricePerBox: 1302.5, availability: 'IN_STOCK', partner: { id: 2, username: 'shop' } }],
  lowestPrice: 1302.5,
});

describe('patch builders send only what changed', () => {
  it('product: unchanged form gives an empty patch; changes and clears are explicit', () => {
    expect(productPatch(product, productToForm(product)).patch).toEqual({});
    const form = {
      ...productToForm(product),
      name: ' Urban Cemento 2 ',
      finish: '',
      sqftPerBox: '',
      categoryId: '3',
    };
    expect(productPatch(product, form).patch).toEqual({
      name: 'Urban Cemento 2',
      categoryId: 3,
      finish: null,
      sqftPerBox: null,
    });
  });
  it('product: rejects what the backend would reject', () => {
    const base = productToForm(product);
    expect(productPatch(product, { ...base, name: ' ' }).error).toBeTruthy();
    expect(productPatch(product, { ...base, sqftPerBox: '-2' }).error).toBeTruthy();
    expect(productPatch(product, { ...base, sqftPerBox: 'abc' }).error).toBeTruthy();
    expect(productPatch(product, { ...base, categoryId: '' }).error).toBeTruthy();
  });
  it('product: colour, pattern and style tags (visualizer suggestions) are sent when changed', () => {
    const tagged = { ...product, colour: 'grey', pattern: null, styleTags: ['modern', 'industrial'] };
    const base = productToForm(tagged);
    expect(productPatch(tagged, { ...base, styleTags: ['industrial', 'modern'] }).patch).toEqual({});
    expect(
      productPatch(tagged, { ...base, colour: '', pattern: ' marble ', styleTags: ['luxury'] }).patch,
    ).toEqual({ colour: null, pattern: 'marble', styleTags: ['luxury'] });
  });
  it('product: an unchanged SKU is not re-sent (avoids a false duplicate-SKU 409)', () => {
    expect('sku' in productPatch(product, { ...productToForm(product), brand: 'RAK' }).patch).toBe(false);
  });
  it('listing and category', () => {
    const l = { pricePerBox: 1302.5, availability: 'IN_STOCK' as const };
    expect(listingPatch(l, '1302.5', 'IN_STOCK').patch).toEqual({});
    expect(listingPatch(l, '1400', 'OUT_OF_STOCK').patch).toEqual({
      pricePerBox: 1400,
      availability: 'OUT_OF_STOCK',
    });
    expect(listingPatch(l, '0', 'IN_STOCK').error).toBeTruthy();
    expect(categoryPatch({ name: 'Aa', description: null }, 'Aa', '').patch).toEqual({});
    expect(categoryPatch({ name: 'Aa', description: 'x' }, 'Bb', '').patch).toEqual({
      name: 'Bb',
      description: null,
    });
  });
});

// ── screens against a stubbed backend
type Call = { method: string; url: string; body: unknown; auth: string | null };
const calls: Call[] = [];
function stubBackend(routes: Record<string, (c: Call) => { status?: number; body: unknown }>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input).replace('http://localhost:5000/api', '');
      const method = init?.method ?? 'GET';
      const call: Call = {
        method,
        url,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
        auth: (init?.headers as Record<string, string>)?.Authorization ?? null,
      };
      calls.push(call);
      const key = Object.keys(routes).find((k) => `${method} ${url.split('?')[0]}` === k);
      if (!key) return new Response(JSON.stringify({ error: `no route ${method} ${url}` }), { status: 500 });
      const r = routes[key]!(call);
      return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
    }),
  );
}
const wrap = (ui: React.ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
};
const listing = (id: number, name: string, price: number, availability: string) => ({
  id,
  productId: id,
  pricePerBox: price,
  availability,
  updatedAt: '2026-12-09T03:00:00.000Z',
  product: { id, name, brand: 'Akij', size: '600x600 mm', finish: 'Matt', sqftPerBox: 15.5 },
});

beforeEach(() => {
  calls.length = 0;
  window.localStorage.clear();
  setToken('tok');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('dealer listings screen', () => {
  const routes = () => ({
    'GET /partner/listings': () => ({
      body: [listing(5, 'Urban Cemento', 1302.5, 'IN_STOCK'), listing(6, 'Wall Tile', 900, 'OUT_OF_STOCK')],
    }),
    'PATCH /partner/listings/5': (c: Call) => ({
      body: { ...listing(5, 'Urban Cemento', 1400, 'IN_STOCK'), ...(c.body as object) },
    }),
    'DELETE /partner/listings/6': () => ({ body: { id: 6, deleted: true } }),
  });

  it('edits only the changed field with the Bearer token', async () => {
    stubBackend(routes());
    wrap(<LiveListings />);
    await screen.findAllByText('Urban Cemento');
    fireEvent.click(screen.getAllByRole('button', { name: /Edit/ })[0]!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Price per box/), { target: { value: '1400' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch.url).toBe('/partner/listings/5');
    expect(patch.body).toEqual({ pricePerBox: 1400 });
    expect(patch.auth).toBe('Bearer tok');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('does not call the backend when nothing changed, and blocks a bad price', async () => {
    stubBackend(routes());
    wrap(<LiveListings />);
    await screen.findAllByText('Urban Cemento');
    fireEvent.click(screen.getAllByRole('button', { name: /Edit/ })[0]!);
    let dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Price per box/), { target: { value: '0' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText(/above 0/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Price per box/), { target: { value: '1302.5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(0);
  });

  it('asks before deleting, then deletes the right listing', async () => {
    stubBackend(routes());
    wrap(<LiveListings />);
    await screen.findAllByText('Wall Tile');
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete listing' })[1]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Wall Tile/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.url === '/partner/listings/6')).toBe(true),
    );
  });
});

describe('admin catalogue manager', () => {
  const cats = [
    { id: 1, name: 'Floor Tiles', description: 'For floors' },
    { id: 2, name: 'Wall Tiles', description: null },
  ];
  const page = { items: [{ ...product }], page: 1, limit: 100, total: 1, totalPages: 1 };

  it('edits a category (changed fields only) and shows the backend reason when a delete is refused', async () => {
    stubBackend({
      'GET /categories': () => ({ body: cats }),
      'GET /products': () => ({ body: page }),
      'PATCH /admin/categories/2': () => ({ body: { id: 2, name: 'Wall Cladding', description: null } }),
      'DELETE /admin/categories/1': () => ({
        status: 409,
        body: { error: 'Category still has products. Move or delete them first.' },
      }),
    });
    wrap(<LiveCatalogManager />);
    await screen.findByText('Wall Tiles');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Floor Tiles' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByText(/still has products/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getAllByRole('button', { name: /Edit/ })[1]!);
    dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Wall Cladding' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ name: 'Wall Cladding' });
  });

  it('edits and deletes a product; the delete warns about its dealer listings', async () => {
    stubBackend({
      'GET /categories': () => ({ body: cats }),
      'GET /products': () => ({ body: page }),
      'PATCH /admin/products/1': () => ({ body: { ...product, brand: 'RAK' } }),
      'DELETE /admin/products/1': () => ({ body: { id: 1, deleted: true } }),
    });
    wrap(<LiveCatalogManager />);
    await screen.findByText('Urban Cemento');

    fireEvent.click(screen.getAllByRole('button', { name: /Edit/ })[2]!); // 2 categories, then the product
    let dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Brand'), { target: { value: 'RAK' } });
    fireEvent.change(within(dialog).getByLabelText('Finish'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ brand: 'RAK', finish: null });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Delete Urban Cemento' }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/1 dealer listing/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.url === '/admin/products/1')).toBe(true),
    );
  });
});
