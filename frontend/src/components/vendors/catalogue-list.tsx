'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { BookOpen, Download, Eye, Search } from 'lucide-react';
import type { VendorCatalogue } from '@/contracts/vendor';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { EmptyState } from '@/components/domain/states';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { filterCatalogues, vendorAssets } from '@/services/vendors';
import { cn } from '@/lib/utils';

/** Covers in the first visible row load eagerly (3 columns at most); the rest are lazy. */
const EAGER = 3;
const COVER_RATIO = '4 / 3';

export function CatalogueList({ slug, catalogues }: { slug: string; catalogues: VendorCatalogue[] }) {
  const t = useTranslations();
  const f = useFormat();
  const [q, setQ] = React.useState('');
  const shown = React.useMemo(() => filterCatalogues(catalogues, q), [catalogues, q]);
  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-sm">
          <span className="sr-only">{t('catalogues.search')}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('catalogues.search')}
            className="pl-9"
            data-testid="catalogue-search"
          />
        </label>
        <p className="text-sm text-text-muted" aria-live="polite">
          {t('catalogues.showing', { shown: f.num(shown.length), total: f.num(catalogues.length) })}
        </p>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={BookOpen} title={t('catalogues.noMatch')} body={q} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="catalogue-grid">
          {shown.map((c, i) => (
            <li key={c.id} className="card flex flex-col overflow-hidden" data-testid="catalogue-card">
              <Link
                href={`/catalogues/${slug}/${c.id}`}
                className="block bg-fill-subtle focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                tabIndex={-1}
                aria-hidden
              >
                <span className="block w-full" style={{ aspectRatio: COVER_RATIO }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- same-origin static page image */}
                  <img
                    src={vendorAssets.cover(slug, c.id)}
                    alt=""
                    width={c.pageWidth}
                    height={c.pageHeight}
                    loading={i < EAGER && !q ? 'eager' : 'lazy'}
                    decoding="async"
                    className="size-full object-contain"
                  />
                </span>
              </Link>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div>
                  <h2 className="text-md font-bold leading-snug">{c.title}</h2>
                  <p className="text-sm text-text-muted">
                    {t('catalogues.pages', { count: c.pages, n: f.num(c.pages) })}
                  </p>
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Link
                    href={`/catalogues/${slug}/${c.id}`}
                    className={cn(buttonVariants({ size: 'sm' }), 'flex-1')}
                    aria-label={t('catalogues.viewTitle', { title: c.title })}
                  >
                    <Eye aria-hidden />
                    {t('catalogues.view')}
                  </Link>
                  {c.downloadUrl && (
                    <a
                      href={c.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'flex-1')}
                      aria-label={t('catalogues.downloadTitle', { title: c.title })}
                    >
                      <Download aria-hidden />
                      {t('catalogues.download')}
                    </a>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
