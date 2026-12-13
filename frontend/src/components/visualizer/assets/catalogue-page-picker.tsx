'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { vendorAssets, vendorService } from '@/services/vendors';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';

export type CataloguePage = { ref: string; url: string };

/** Picks one page of a vendor catalogue (vendors/<slug>/vendor.json) as the source for cropping faces. */
export function CataloguePagePicker({ onChange }: { onChange: (page: CataloguePage) => void }) {
  const t = useTranslations();
  const vendors = React.useMemo(() => vendorService.all().sort((a, b) => a.name.localeCompare(b.name)), []);
  const [slug, setSlug] = React.useState(vendors[0]?.slug ?? '');
  const vendor = vendors.find((v) => v.slug === slug);
  const [catId, setCatId] = React.useState(vendor?.catalogues[0]?.id ?? '');
  const cat = vendor?.catalogues.find((c) => c.id === catId);
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    if (!vendor || !cat) return;
    onChange({
      ref: `${vendor.slug}/${cat.id}/p-${String(page).padStart(3, '0')}`,
      url: vendorAssets.page(vendor.slug, cat.id, page),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- report when the selection changes
  }, [slug, catId, page]);

  if (vendors.length === 0) return <p className="text-sm text-text-muted">{t('vizAssets.noCatalogues')}</p>;
  const pages = cat?.pages ?? 1;
  const go = (n: number) => setPage(Math.min(Math.max(1, n), pages));

  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div>
        <Label htmlFor="cp-vendor">{t('vizAssets.vendor')}</Label>
        <Select
          id="cp-vendor"
          value={slug}
          onChange={(e) => {
            const v = vendors.find((x) => x.slug === e.target.value);
            setSlug(e.target.value);
            setCatId(v?.catalogues[0]?.id ?? '');
            setPage(1);
          }}
        >
          {vendors.map((v) => (
            <option key={v.slug} value={v.slug}>
              {v.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="cp-cat">{t('vizAssets.catalogue')}</Label>
        <Select
          id="cp-cat"
          value={catId}
          onChange={(e) => {
            setCatId(e.target.value);
            setPage(1);
          }}
        >
          {vendor?.catalogues.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="cp-page">{t('vizAssets.page', { pages })}</Label>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="secondary"
            onClick={() => go(page - 1)}
            aria-label={t('vizAssets.prevPage')}
          >
            <ChevronLeft />
          </Button>
          <Input
            id="cp-page"
            type="number"
            min={1}
            max={pages}
            value={page}
            onChange={(e) => go(Number(e.target.value) || 1)}
            className="w-20 text-center"
          />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            onClick={() => go(page + 1)}
            aria-label={t('vizAssets.nextPage')}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
