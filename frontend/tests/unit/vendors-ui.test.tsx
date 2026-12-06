import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/messages/en.json';
import { rawVendors } from '@/lib/vendors';
import { parseVendors } from '@/services/vendors';
import { CatalogueList } from '@/components/vendors/catalogue-list';
import { CatalogueViewer, clampPage } from '@/components/vendors/catalogue-viewer';
import { VendorGrid } from '@/components/vendors/vendor-grid';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...p}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const example = parseVendors(rawVendors).find((v) => v.slug === '_example')!;
const cat = example.catalogues[0];
const wrap = (ui: React.ReactElement) =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
      {ui}
    </NextIntlClientProvider>,
  );

describe('_example vendor renders through the generic components', () => {
  it('vendor grid shows the vendor with its catalogue count, and an empty state when there are none', () => {
    const { unmount } = wrap(<VendorGrid vendors={[{ ...example, featured: true }]} />);
    const link = screen.getByRole('link', { name: /Example/ });
    expect(link).toHaveAttribute('href', '/catalogues/_example');
    expect(link).toHaveTextContent('1 catalogue');
    unmount();
    wrap(<VendorGrid vendors={[]} />);
    expect(screen.getByText('No catalogues yet')).toBeInTheDocument();
  });

  it('catalogue cards: cover with explicit size, View link, Download in a new tab, title search', () => {
    wrap(<CatalogueList slug="_example" catalogues={example.catalogues} />);
    const card = screen.getAllByTestId('catalogue-card')[0];
    expect(within(card).getByRole('heading')).toHaveTextContent('Sample Catalogue');
    expect(card).toHaveTextContent('3 pages');
    const img = card.querySelector('img')!;
    // The cover is the full-quality first page, sized from its real dimensions.
    expect(img).toHaveAttribute('src', '/vendors/_example/sample-catalogue/p-001.jpg');
    expect(img).toHaveAttribute('width', String(cat.pageWidth));
    expect(img).toHaveAttribute('height', String(cat.pageHeight));
    expect(within(card).getByRole('link', { name: /View Sample Catalogue/ })).toHaveAttribute(
      'href',
      '/catalogues/_example/sample-catalogue',
    );
    const dl = within(card).getByRole('link', { name: /Download Sample Catalogue/ });
    expect(dl).toHaveAttribute('href', cat.downloadUrl);
    expect(dl).toHaveAttribute('target', '_blank');
    expect(dl).toHaveAttribute('rel', 'noopener noreferrer');
    fireEvent.change(screen.getByTestId('catalogue-search'), { target: { value: 'zzz' } });
    expect(screen.queryAllByTestId('catalogue-card')).toHaveLength(0);
    expect(screen.getByText('No catalogue matches that title')).toBeInTheDocument();
  });

  it('hides Download when downloadUrl is empty', () => {
    wrap(<CatalogueList slug="_example" catalogues={[{ ...cat, downloadUrl: '' }]} />);
    expect(screen.queryByRole('link', { name: /Download/ })).toBeNull();
  });

  it('viewer: alt text, buttons, keys, swipe, clamping and ?page sync', () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    wrap(<CatalogueViewer slug="_example" vendorName={example.name} catalogue={cat} initialPage={99} />);
    const counter = screen.getByTestId('viewer-counter');
    // Out-of-range deep link clamps to the last page.
    expect(counter).toHaveTextContent('3 / 3');
    expect(screen.getByTestId('viewer-page')).toHaveAttribute('alt', 'Sample Catalogue, page 3 of 3');
    expect(String(replace.mock.calls.at(-1)?.[2])).toMatch(/page=3$/);
    fireEvent.keyDown(window, { key: 'Home' });
    expect(counter).toHaveTextContent('1 / 3');
    expect(screen.getAllByRole('button', { name: 'Previous page' })[0]).toBeDisabled();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(counter).toHaveTextContent('2 / 3');
    fireEvent.click(screen.getAllByRole('button', { name: 'Next page' })[1]);
    expect(counter).toHaveTextContent('3 / 3');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(counter).toHaveTextContent('3 / 3');
    expect(screen.getByTestId('viewer-page')).toHaveAttribute(
      'src',
      '/vendors/_example/sample-catalogue/p-003.jpg',
    );
    // Swipe right → previous page; a two-finger gesture (pinch) never turns the page.
    const stage = screen.getByTestId('viewer-stage');
    fireEvent.touchStart(stage, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(stage, { touches: [], changedTouches: [{ clientX: 150, clientY: 110 }] });
    expect(counter).toHaveTextContent('3 / 3');
    fireEvent.touchStart(stage, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(stage, { touches: [], changedTouches: [{ clientX: 260, clientY: 105 }] });
    expect(counter).toHaveTextContent('2 / 3');
    fireEvent.touchStart(stage, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchStart(stage, {
      touches: [
        { clientX: 100, clientY: 100 },
        { clientX: 200, clientY: 100 },
      ],
    });
    fireEvent.touchEnd(stage, { touches: [], changedTouches: [{ clientX: 300, clientY: 100 }] });
    expect(counter).toHaveTextContent('2 / 3');
    expect(String(replace.mock.calls.at(-1)?.[2])).toMatch(/page=2$/);
    replace.mockRestore();
  });

  it('viewer: thumbnail grid jumps to a page and the error state offers a retry', async () => {
    wrap(<CatalogueViewer slug="_example" vendorName={example.name} catalogue={cat} initialPage={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show all page thumbnails' }));
    const grid = await screen.findByTestId('thumb-grid');
    expect(grid.querySelectorAll('img[loading="lazy"]')).toHaveLength(3);
    // Grid tiles use the full-quality pages too (no separate thumbnails).
    expect(grid.querySelector('img')).toHaveAttribute('src', '/vendors/_example/sample-catalogue/p-001.jpg');
    expect(grid.querySelector('img[src*="thumbs"]')).toBeNull();
    fireEvent.click(within(grid).getByRole('button', { name: 'Go to page 3' }));
    expect(screen.getByTestId('viewer-counter')).toHaveTextContent('3 / 3');
    act(() => {
      fireEvent.error(screen.getByTestId('viewer-page'));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('This page could not be loaded.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByTestId('viewer-page').getAttribute('src')).toMatch(/p-003\.jpg\?r=1$/);
  });

  it('clamps pages', () => {
    expect([clampPage(0, 5), clampPage(7, 5), clampPage(NaN, 5), clampPage(2.7, 5)]).toEqual([1, 5, 1, 2]);
  });
});
