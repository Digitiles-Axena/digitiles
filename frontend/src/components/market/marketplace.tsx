'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { LayoutGrid, List, SlidersHorizontal, X, GitCompare } from 'lucide-react';
import type { ProductQuery } from '@/contracts';
import { useCategories, useProducts } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { ProductCard } from '@/components/domain/product-card';
import { GridSkeleton, NoResults, ErrorState } from '@/components/domain/states';
import { PageHeader, Pagination } from '@/components/domain/blocks';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/checkbox';
import { Select, Label, Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { COLOURS, DESIGNS, DISTRICTS, SPACES, finishLabel } from '@/lib/geo';
import { cn } from '@/lib/utils';

const ARR = ['brand', 'size', 'finish', 'colour', 'origin'] as const;
const STR = ['q', 'category', 'space', 'design', 'type', 'district', 'sort'] as const;
const BOOL = ['verified', 'inStock', 'antiSkid'] as const;

/** URL is the single source of truth for filters (shareable, back-button safe). */
export function parseQuery(sp: URLSearchParams): ProductQuery {
  const q: Record<string, unknown> = {};
  for (const k of STR) {
    const v = sp.get(k);
    if (v) q[k] = v;
  }
  for (const k of ARR) {
    const v = sp
      .getAll(k)
      .flatMap((x) => x.split(','))
      .filter(Boolean);
    if (v.length) q[k] = v;
  }
  for (const k of BOOL) if (sp.get(k) === '1') q[k] = true;
  for (const k of ['priceMin', 'priceMax', 'page'] as const) {
    const v = Number(sp.get(k));
    if (v > 0) q[k] = v;
  }
  return q as ProductQuery;
}

export function Marketplace() {
  const t = useTranslations();
  const f = useFormat();
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = React.useMemo(() => parseQuery(new URLSearchParams(sp.toString())), [sp]);
  const page = query.page ?? 1;
  const products = useProducts({ ...query, page, pageSize: 12 });
  const cats = useCategories();
  const [layout, setLayout] = React.useState<'grid' | 'list'>('grid');
  const compare = (sp.get('compare') ?? '').split(',').filter(Boolean);

  const update = (mut: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams(sp.toString());
    mut(p);
    if (!p.has('page-keep')) p.delete('page');
    p.delete('page-keep');
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };
  const toggleArr = (k: string, v: string) =>
    update((p) => {
      const cur = (p.get(k) ?? '').split(',').filter(Boolean);
      const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
      p.delete(k);
      if (next.length) p.set(k, next.join(','));
    });
  const setStr = (k: string, v: string) => update((p) => (v ? p.set(k, v) : p.delete(k)));
  const toggleBool = (k: string) => update((p) => (p.get(k) === '1' ? p.delete(k) : p.set(k, '1')));
  const toggleCompare = (id: string) =>
    update((p) => {
      const next = compare.includes(id) ? compare.filter((x) => x !== id) : [...compare, id].slice(0, 4);
      p.delete('compare');
      if (next.length) p.set('compare', next.join(','));
      p.set('page-keep', '1');
    });
  const clear = () => router.replace(pathname);
  const facets = products.data?.facets;
  const active = [
    ...STR.filter((k) => k !== 'sort' && query[k]).map((k) => [k, String(query[k])]),
    ...ARR.flatMap((k) => (query[k] ?? []).map((v) => [k, v])),
    ...BOOL.filter((k) => query[k]).map((k) => [k, '1']),
  ] as [string, string][];

  const Filters = (
    <div className="space-y-5" aria-label={t('market.filters')}>
      <FilterGroup title={t('market.category')}>
        <Select
          aria-label={t('market.category')}
          value={query.category ?? ''}
          onChange={(e) => setStr('category', e.target.value)}
        >
          <option value="">{t('market.all')}</option>
          {cats.data?.items.map((c) => (
            <option key={c.id} value={c.slug}>
              {f.tx(c.name)}
            </option>
          ))}
        </Select>
      </FilterGroup>
      <FilterGroup title={t('market.space')}>
        <div className="flex flex-wrap gap-1.5">
          {SPACES.map((s) => (
            <Chip key={s} on={query.space === s} onClick={() => setStr('space', query.space === s ? '' : s)}>
              {t(`taxonomy.space.${s}`)}
            </Chip>
          ))}
        </div>
      </FilterGroup>
      {facets && facets.brands.length > 0 && (
        <FilterGroup title={t('market.brand')}>
          {facets.brands.map((b) => (
            <CheckRow
              key={b.value}
              label={b.value}
              count={f.num(b.count)}
              checked={!!query.brand?.includes(b.value)}
              onChange={() => toggleArr('brand', b.value)}
            />
          ))}
        </FilterGroup>
      )}
      {facets && facets.sizes.length > 0 && (
        <FilterGroup title={t('market.size')}>
          {facets.sizes.map((b) => (
            <CheckRow
              key={b.value}
              label={f.digits(b.value)}
              count={f.num(b.count)}
              checked={!!query.size?.includes(b.value)}
              onChange={() => toggleArr('size', b.value)}
            />
          ))}
        </FilterGroup>
      )}
      {facets && facets.finishes.length > 0 && (
        <FilterGroup title={t('market.finish')}>
          {facets.finishes.map((b) => (
            <CheckRow
              key={b.value}
              label={finishLabel(t, b.value)}
              count={f.num(b.count)}
              checked={!!query.finish?.includes(b.value)}
              onChange={() => toggleArr('finish', b.value)}
            />
          ))}
        </FilterGroup>
      )}
      <FilterGroup title={t('market.colour')}>
        <div className="flex flex-wrap gap-1.5">
          {COLOURS.map((c) => (
            <Chip key={c} on={!!query.colour?.includes(c)} onClick={() => toggleArr('colour', c)}>
              {t(`taxonomy.colour.${c}`)}
            </Chip>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title={t('market.design')}>
        <div className="flex flex-wrap gap-1.5">
          {DESIGNS.map((c) => (
            <Chip
              key={c}
              on={query.design === c}
              onClick={() => setStr('design', query.design === c ? '' : c)}
            >
              {t(`taxonomy.design.${c}`)}
            </Chip>
          ))}
        </div>
      </FilterGroup>
      {facets && facets.origins.length > 0 && (
        <FilterGroup title={t('market.origin')}>
          {facets.origins.map((b) => (
            <CheckRow
              key={b.value}
              label={b.value}
              count={f.num(b.count)}
              checked={!!query.origin?.includes(b.value)}
              onChange={() => toggleArr('origin', b.value)}
            />
          ))}
        </FilterGroup>
      )}
      <FilterGroup title={t('market.price')}>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            aria-label={t('market.priceMin')}
            placeholder={t('market.priceMin')}
            defaultValue={query.priceMin ? query.priceMin / 100 : ''}
            onBlur={(e) => setStr('priceMin', e.target.value ? String(Number(e.target.value) * 100) : '')}
          />
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            aria-label={t('market.priceMax')}
            placeholder={t('market.priceMax')}
            defaultValue={query.priceMax ? query.priceMax / 100 : ''}
            onBlur={(e) => setStr('priceMax', e.target.value ? String(Number(e.target.value) * 100) : '')}
          />
        </div>
      </FilterGroup>
      <FilterGroup title={t('market.location')}>
        <Select
          aria-label={t('market.location')}
          value={query.district ?? ''}
          onChange={(e) => setStr('district', e.target.value)}
        >
          <option value="">{t('market.all')}</option>
          {DISTRICTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d[f.locale]}
            </option>
          ))}
        </Select>
      </FilterGroup>
      <div className="space-y-3">
        {BOOL.map((k) => (
          <label key={k} className="flex items-center justify-between gap-2 text-base">
            <span>{t(`market.${k}`)}</span>
            <Switch checked={!!query[k]} onCheckedChange={() => toggleBool(k)} />
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className="container pb-24 pt-6">
      <PageHeader
        title={query.q ? t('market.resultsFor', { q: query.q }) : t('market.title')}
        subtitle={t('market.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('nav.marketplace') }]}
      />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">
          <div className="card sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto p-4">{Filters}</div>
        </aside>
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary" className="lg:hidden">
                  <SlidersHorizontal />
                  {t('market.filters')}
                  {active.length > 0 && <Badge tone="primary">{f.num(active.length)}</Badge>}
                </Button>
              </DialogTrigger>
              <DialogContent side="bottom" title={t('market.filters')} closeLabel={t('actions.close')}>
                {Filters}
              </DialogContent>
            </Dialog>
            <p className="text-sm text-text-muted" aria-live="polite">
              {products.data ? t('market.count', { n: f.num(products.data.total) }) : ''}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <Label htmlFor="sort" className="sr-only">
                {t('market.sort')}
              </Label>
              <Select
                id="sort"
                className="w-auto"
                value={query.sort ?? 'relevance'}
                onChange={(e) => setStr('sort', e.target.value === 'relevance' ? '' : e.target.value)}
              >
                {(['relevance', 'price_asc', 'price_desc', 'newest', 'trending'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`market.sorts.${s}`)}
                  </option>
                ))}
              </Select>
              <div
                className="flex rounded-ctl border border-border"
                role="group"
                aria-label={t('market.layout')}
              >
                <Button
                  size="icon"
                  variant={layout === 'grid' ? 'soft' : 'ghost'}
                  aria-pressed={layout === 'grid'}
                  aria-label={t('market.grid')}
                  onClick={() => setLayout('grid')}
                >
                  <LayoutGrid />
                </Button>
                <Button
                  size="icon"
                  variant={layout === 'list' ? 'soft' : 'ghost'}
                  aria-pressed={layout === 'list'}
                  aria-label={t('market.list')}
                  onClick={() => setLayout('list')}
                >
                  <List />
                </Button>
              </div>
            </div>
          </div>
          {active.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {active.map(([k, v]) => (
                <button
                  key={`${k}-${v}`}
                  type="button"
                  onClick={() =>
                    (ARR as readonly string[]).includes(k)
                      ? toggleArr(k, v)
                      : (BOOL as readonly string[]).includes(k)
                        ? toggleBool(k)
                        : setStr(k, '')
                  }
                  className="inline-flex items-center gap-1 rounded-pill bg-primary-tint px-3 py-1 text-sm font-semibold text-primary-on-tint"
                >
                  {k === 'q'
                    ? `"${v}"`
                    : (BOOL as readonly string[]).includes(k)
                      ? t(`market.${k as 'verified'}`)
                      : v}
                  <X className="size-3.5" aria-label={t('actions.remove')} />
                </button>
              ))}
              <Button variant="link" size="sm" onClick={clear}>
                {t('market.clearAll')}
              </Button>
            </div>
          )}
          {products.isLoading ? (
            <GridSkeleton count={8} />
          ) : products.isError ? (
            <ErrorState error={products.error} onRetry={() => products.refetch()} />
          ) : !products.data?.items.length ? (
            <NoResults onReset={clear} />
          ) : (
            <>
              <ul
                className={cn(
                  layout === 'grid'
                    ? 'grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4'
                    : 'space-y-3',
                  products.isFetching && 'opacity-70 transition-opacity',
                )}
                data-testid="product-results"
              >
                {products.data.items.map((p) => (
                  <li key={p.id} className="relative">
                    <ProductCard p={p} layout={layout} />
                    <label className="mt-1.5 flex items-center gap-2 text-sm text-text-muted">
                      <Checkbox
                        checked={compare.includes(p.id)}
                        disabled={!compare.includes(p.id) && compare.length >= 4}
                        onCheckedChange={() => toggleCompare(p.id)}
                        aria-label={t('market.compareThis', { name: f.tx(p.name) })}
                      />
                      {t('market.compare')}
                    </label>
                  </li>
                ))}
              </ul>
              <Pagination
                page={page}
                pageSize={12}
                total={products.data.total}
                onPage={(n) =>
                  update((p) => {
                    p.set('page', String(n));
                    p.set('page-keep', '1');
                  })
                }
              />
            </>
          )}
        </div>
      </div>
      {compare.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-card p-3 shadow-overlay md:bottom-0">
          <div className="container flex items-center gap-3">
            <GitCompare className="size-5 text-primary" aria-hidden />
            <p className="text-base font-semibold">
              {t('market.compareCount', { n: f.num(compare.length) })}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                update((p) => {
                  p.delete('compare');
                  p.set('page-keep', '1');
                })
              }
            >
              {t('actions.clear')}
            </Button>
            <Button asChild className="ml-auto" disabled={compare.length < 2}>
              <Link href={`/compare?ids=${compare.join(',')}`}>{t('market.compareNow')}</Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{title}</legend>
      <div className="space-y-1.5">{children}</div>
    </fieldset>
  );
}
function CheckRow({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-base">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      <span className="flex-1">{label}</span>
      <span className="text-xs text-text-muted">{count}</span>
    </label>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-[32px] rounded-pill border px-3 text-sm font-semibold transition-colors',
        on ? 'border-primary bg-primary-tint text-primary-on-tint' : 'border-border hover:border-primary',
      )}
    >
      {children}
    </button>
  );
}
