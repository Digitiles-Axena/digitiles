'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, ImageOff, LayoutGrid } from 'lucide-react';
import type { VendorCatalogue } from '@/contracts/vendor';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { vendorAssets } from '@/services/vendors';
import { cn } from '@/lib/utils';

export const clampPage = (n: number, total: number) =>
  Number.isFinite(n) ? Math.min(total, Math.max(1, Math.trunc(n))) : 1;

/** Space the page image may not use: site header, title bar, toolbar and margins. */
const CHROME_PX = 290;
const SWIPE_PX = 50;

/**
 * Simple page-by-page catalogue viewer: one image at a time, arrows / keys / swipe / thumbnail grid, ?page=N kept in
 * the URL with history.replaceState. No zoom code (browser pinch-zoom stays available), no animation.
 */
export function CatalogueViewer({
  slug,
  vendorName,
  catalogue,
  initialPage,
}: {
  slug: string;
  vendorName: string;
  catalogue: VendorCatalogue;
  initialPage: number;
}) {
  const t = useTranslations();
  const f = useFormat();
  const { id, title, pages: total, pageWidth: w, pageHeight: h, downloadUrl } = catalogue;
  const [page, setPage] = React.useState(() => clampPage(initialPage, total));
  const [status, setStatus] = React.useState<'loading' | 'loaded' | 'error'>('loading');
  const [retry, setRetry] = React.useState(0);
  const [gridOpen, setGridOpen] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement>(null);

  const go = React.useCallback((n: number) => setPage(clampPage(n, total)), [total]);

  // The page may be prerendered without the query string: take ?page=N from the address bar on mount.
  const [synced, setSynced] = React.useState(false);
  React.useEffect(() => {
    const p = new URL(window.location.href).searchParams.get('page');
    if (p !== null) setPage(clampPage(Number(p), total));
    setSynced(true);
  }, [total]);

  // Keep ?page=N in sync without adding history entries (and fix an out-of-range deep link).
  React.useEffect(() => {
    if (!synced) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('page') === String(page)) return;
    url.searchParams.set('page', String(page));
    window.history.replaceState(window.history.state, '', url);
  }, [page, synced]);

  // New page: show the skeleton (painted underneath the image) until it has loaded (a cached image may already be complete).
  React.useEffect(() => {
    const img = imgRef.current;
    setStatus(img?.complete && img.naturalWidth > 0 ? 'loaded' : 'loading');
  }, [page, retry]);

  // Preload the neighbours so turning pages feels instant.
  React.useEffect(() => {
    for (const n of [page + 1, page - 1])
      if (n >= 1 && n <= total) {
        const im = new Image();
        im.decoding = 'async';
        im.src = vendorAssets.page(slug, id, n);
      }
  }, [page, total, slug, id]);

  // Arrow keys (and Home/End), unless typing or the thumbnail grid is open.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (gridOpen || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const delta = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key];
      if (delta) {
        e.preventDefault();
        setPage((p) => clampPage(p + delta, total));
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        setPage(e.key === 'Home' ? 1 : total);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gridOpen, total]);

  // Horizontal one-finger swipe. touch-action: pan-y pinch-zoom leaves scrolling and pinch-zoom to the browser;
  // multi-touch and zoomed-in panning never turn the page.
  const touch = React.useRef<{ x: number; y: number; multi: boolean } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 1) {
      if (touch.current) touch.current.multi = true;
      return;
    }
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, multi: false };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    if (!s || e.touches.length > 0) return;
    touch.current = null;
    if (s.multi || (window.visualViewport?.scale ?? 1) > 1.01) return;
    const dx = e.changedTouches[0].clientX - s.x;
    const dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) go(page + (dx < 0 ? 1 : -1));
  };

  const pageAlt = (n: number) =>
    t('catalogues.viewer.pageAlt', { title, page: f.num(n), total: f.num(total) });
  const src = vendorAssets.page(slug, id, page);
  const arrow =
    'absolute top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-border bg-card/90 text-text shadow-overlay hover:bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-30 md:size-14 [&_svg]:size-6';

  return (
    <div className="container pb-10 pt-4" data-testid="catalogue-viewer">
      {/* Title bar */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link
          href={`/catalogues/${slug}`}
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), '-ml-2')}
          aria-label={t('catalogues.backTo', { name: vendorName })}
        >
          <ArrowLeft aria-hidden />
          <span className="max-sm:sr-only">{vendorName}</span>
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h1>
        {downloadUrl && (
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            aria-label={t('catalogues.downloadTitle', { title })}
          >
            <Download aria-hidden />
            <span className="max-sm:sr-only">{t('catalogues.download')}</span>
          </a>
        )}
      </div>

      {/* Page */}
      <div className="relative">
        <div
          className="relative mx-auto overflow-hidden rounded-card border border-border bg-fill-subtle"
          // touch-action keeps vertical scrolling and pinch-zoom with the browser.
          style={{
            aspectRatio: `${w} / ${h}`,
            width: `min(100%, calc((100dvh - ${CHROME_PX}px) * ${w / h}))`,
            touchAction: 'pan-y pinch-zoom',
          }}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onTouchCancel={() => (touch.current = null)}
          data-testid="viewer-stage"
        >
          {status === 'loading' && (
            <div
              aria-hidden
              className="absolute inset-0 bg-fill-warm motion-safe:animate-pulse"
              data-testid="viewer-skeleton"
            />
          )}
          {status === 'error' ? (
            <div role="alert" className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <ImageOff className="mx-auto mb-2 size-8 text-text-muted" aria-hidden />
                <p className="mb-3 text-sm">{t('catalogues.viewer.loadError')}</p>
                <Button variant="secondary" size="sm" onClick={() => setRetry((r) => r + 1)}>
                  {t('catalogues.viewer.retry')}
                </Button>
              </div>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- same-origin static page image, explicit size
            <img
              key={`${page}-${retry}`}
              ref={imgRef}
              src={retry ? `${src}?r=${retry}` : src}
              alt={pageAlt(page)}
              width={w}
              height={h}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              draggable={false}
              onLoad={() => setStatus('loaded')}
              onError={() => setStatus('error')}
              className="relative size-full select-none object-contain"
              data-testid="viewer-page"
            />
          )}
        </div>
        <button
          type="button"
          className={cn(arrow, 'left-0 md:left-2')}
          onClick={() => go(page - 1)}
          disabled={page <= 1}
          aria-label={t('catalogues.viewer.prev')}
        >
          <ChevronLeft aria-hidden />
        </button>
        <button
          type="button"
          className={cn(arrow, 'right-0 md:right-2')}
          onClick={() => go(page + 1)}
          disabled={page >= total}
          aria-label={t('catalogues.viewer.next')}
        >
          <ChevronRight aria-hidden />
        </button>
      </div>

      {/* Toolbar */}
      <div className="mt-3 flex items-center justify-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => go(page - 1)}
          disabled={page <= 1}
          aria-label={t('catalogues.viewer.prev')}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <p
          className="min-w-20 text-center text-sm font-semibold tabular-nums"
          aria-live="polite"
          data-testid="viewer-counter"
        >
          {t('catalogues.viewer.counter', { page: f.num(page), total: f.num(total) })}
        </p>
        <Button
          variant="secondary"
          size="icon"
          onClick={() => go(page + 1)}
          disabled={page >= total}
          aria-label={t('catalogues.viewer.next')}
        >
          <ChevronRight aria-hidden />
        </Button>
        <Dialog open={gridOpen} onOpenChange={setGridOpen}>
          <DialogTrigger asChild>
            <Button
              variant="secondary"
              size="sm"
              className="ml-2"
              aria-label={t('catalogues.viewer.gridOpen')}
            >
              <LayoutGrid aria-hidden />
              <span className="max-sm:sr-only">{t('catalogues.viewer.grid')}</span>
            </Button>
          </DialogTrigger>
          <DialogContent
            title={title}
            description={t('catalogues.viewer.grid')}
            closeLabel={t('actions.close')}
            className="md:max-w-4xl"
          >
            <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6" data-testid="thumb-grid">
              {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
                <li key={n}>
                  <button
                    type="button"
                    onClick={() => {
                      go(n);
                      setGridOpen(false);
                    }}
                    aria-label={t('catalogues.viewer.goTo', { page: f.num(n) })}
                    aria-current={n === page ? 'page' : undefined}
                    className={cn(
                      'block w-full overflow-hidden rounded-ctl border bg-fill-subtle text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                      n === page
                        ? 'border-primary ring-2 ring-primary'
                        : 'border-border hover:border-primary',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- same-origin static page image */}
                    <img
                      src={vendorAssets.page(slug, id, n)}
                      alt=""
                      width={w}
                      height={h}
                      loading="lazy"
                      decoding="async"
                      className="h-auto w-full"
                    />
                    <span className="block py-0.5 text-center text-xs tabular-nums">{f.num(n)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </DialogContent>
        </Dialog>
      </div>
      <p className="mt-2 text-center text-xs text-text-muted">{t('catalogues.viewer.hint')}</p>
    </div>
  );
}
