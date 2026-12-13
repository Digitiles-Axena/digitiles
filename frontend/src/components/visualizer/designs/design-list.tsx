'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Columns3, ImageIcon, Pencil, Plus, Share2, Trash2 } from 'lucide-react';
import type { DesignSummary, ProductDetail } from '@/contracts';
import { MAX_COMPARE, productTotals } from '@/domain/designs';
import type { SurfaceId } from '@/domain/room';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { catalogService } from '@/services/catalog';
import { designService } from '@/services/designs';
import { ApiError } from '@/services/http';
import { PageHeader } from '@/components/domain/blocks';
import { EmptyState, ErrorState, GridSkeleton, ListSkeleton } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/feedback';
import { useRoomName } from '../room/room-panel';
import { ConvertActions, ShareControls } from './design-actions';

const LIST_KEY = ['designs'] as const;

/** A saved design's picture (a short-lived link; the room photo itself is never shown here). */
function DesignImage({ url, alt, className }: { url: string | null; alt: string; className?: string }) {
  const [failed, setFailed] = React.useState(false);
  if (!url || failed)
    return (
      <div className={`grid place-items-center bg-fill-subtle text-text-muted ${className ?? ''}`}>
        <ImageIcon className="size-8" aria-hidden />
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
    <img src={url} alt={alt} className={`object-cover ${className ?? ''}`} onError={() => setFailed(true)} />
  );
}

function ModeBadge({ mode }: { mode: DesignSummary['mode'] }) {
  const t = useTranslations();
  return <Badge tone={mode === 'room3d' ? 'neutral' : 'primary'}>{t(`vizDesigns.modes.${mode}`)}</Badge>;
}

/** The customer's saved designs: open, share, delete, and pick up to three to compare. */
export function DesignList() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const roomName = useRoomName();
  const q = useQuery({ queryKey: LIST_KEY, queryFn: designService.list });
  const [picked, setPicked] = React.useState<string[]>([]);
  const [sharing, setSharing] = React.useState<DesignSummary | null>(null);
  const [deleting, setDeleting] = React.useState<DesignSummary | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => designService.remove(id),
    onSuccess: (_r, id) => {
      setDeleting(null);
      setPicked((p) => p.filter((x) => x !== id));
      void qc.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
  const toggle = (id: string, on: boolean) =>
    setPicked((p) => (on ? (p.length < MAX_COMPARE ? [...p, id] : p) : p.filter((x) => x !== id)));

  return (
    <div>
      <PageHeader
        title={t('vizDesigns.listTitle')}
        subtitle={t('vizDesigns.listSub')}
        actions={
          <Button asChild>
            <Link href="/visualizer">
              <Plus />
              {t('vizDesigns.newDesign')}
            </Link>
          </Button>
        }
      />
      {q.isLoading ? (
        <GridSkeleton count={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState
          title={t('vizDesigns.emptyTitle')}
          body={t('vizDesigns.empty')}
          action={
            <Button asChild>
              <Link href="/visualizer">{t('vizDesigns.newDesign')}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div
            className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-card border border-border bg-card p-3"
            role="region"
            aria-label={t('vizDesigns.compareBar')}
          >
            <p className="text-sm text-text-muted">
              {t('vizDesigns.comparePick', { n: picked.length, max: MAX_COMPARE })}
            </p>
            <Button
              size="sm"
              className="ml-auto"
              disabled={picked.length < 2}
              asChild={picked.length >= 2}
              data-testid="compare-open"
            >
              {picked.length >= 2 ? (
                <Link href={`/account/designs/compare?ids=${picked.map(encodeURIComponent).join(',')}`}>
                  <Columns3 />
                  {t('vizDesigns.compare')}
                </Link>
              ) : (
                <>
                  <Columns3 />
                  {t('vizDesigns.compare')}
                </>
              )}
            </Button>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="design-list">
            {q.data.map((d) => {
              const on = picked.includes(d.id);
              const products = productTotals(d.products);
              return (
                <li key={d.id} className="card flex flex-col overflow-hidden" data-testid="design-card">
                  <Link href={`/visualizer?design=${encodeURIComponent(d.id)}`} className="block">
                    <DesignImage url={d.thumbUrl} alt={d.title} className="aspect-[4/3] w-full" />
                  </Link>
                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{d.title}</h2>
                      <ModeBadge mode={d.mode} />
                    </div>
                    <p className="text-sm text-text-muted">
                      {roomName(d.roomType)} · {t('vizDesigns.productCount', { n: products.length })} ·{' '}
                      {f.date(d.updatedAt)}
                    </p>
                    {d.shareUrl && (
                      <p className="text-sm text-success-fg">
                        <Share2 className="mr-1 inline size-4" aria-hidden />
                        {t('vizDesigns.sharedBadge')}
                      </p>
                    )}
                    <label className="mt-auto flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={on}
                        disabled={!on && picked.length >= MAX_COMPARE}
                        onCheckedChange={(v) => toggle(d.id, v === true)}
                        aria-label={t('vizDesigns.compareThis', { title: d.title })}
                      />
                      {t('vizDesigns.compareLabel')}
                    </label>
                    <div className="flex flex-wrap gap-1">
                      <Button size="sm" variant="secondary" asChild>
                        <Link href={`/visualizer?design=${encodeURIComponent(d.id)}`}>
                          <Pencil />
                          {t('vizDesigns.open')}
                        </Link>
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setSharing(d)}>
                        <Share2 />
                        {t('vizDesigns.shareShort')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleting(d)}
                        aria-label={t('vizDesigns.deleteThis', { title: d.title })}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Dialog open={!!sharing} onOpenChange={(o) => !o && setSharing(null)}>
        {sharing && (
          <DialogContent title={t('vizDesigns.shareTitle', { title: sharing.title })}>
            <ShareControls
              designId={sharing.id}
              shareUrl={sharing.shareUrl}
              productIds={sharing.products.map((x) => x.productId)}
              onChange={(shareUrl) => {
                setSharing({ ...sharing, shareUrl });
                void qc.invalidateQueries({ queryKey: LIST_KEY });
              }}
            />
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        {deleting && (
          <DialogContent title={t('vizDesigns.deleteTitle')} description={deleting.title}>
            <p className="text-sm">{t('vizDesigns.deleteBody')}</p>
            {remove.isError && (
              <Alert tone="error" className="mt-3">
                {remove.error instanceof ApiError ? f.tx(remove.error.text) : t('states.error')}
              </Alert>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleting(null)}>
                {t('actions.cancel')}
              </Button>
              <Button
                variant="danger"
                loading={remove.isPending}
                onClick={() => remove.mutate(deleting.id)}
                data-testid="design-delete-confirm"
              >
                {t('vizDesigns.delete')}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

/** Up to three designs side by side: picture, tiles per surface, boxes and an estimate from current prices. */
export function DesignCompare({ ids }: { ids: string[] }) {
  const t = useTranslations();
  const f = useFormat();
  const roomName = useRoomName();
  const designs = useQueries({
    queries: ids.slice(0, MAX_COMPARE).map((id) => ({
      queryKey: ['design', id],
      queryFn: () => designService.get(id),
      retry: false,
    })),
  });
  const productIds = [
    ...new Set(
      designs.flatMap((q) => q.data?.surfaces.flatMap((s) => (s.productId ? [s.productId] : [])) ?? []),
    ),
  ];
  const products = useQueries({
    queries: productIds.map((id) => ({
      queryKey: ['product', id],
      queryFn: () => catalogService.product(id),
      retry: false,
      staleTime: 60_000,
    })),
  });
  const detail = new Map<string, ProductDetail>();
  products.forEach((q, i) => q.data && detail.set(productIds[i]!, q.data));
  const surfaceName = (id: SurfaceId) => t(`viz3d.surfaces.${id}`);

  return (
    <div>
      <PageHeader
        title={t('vizDesigns.compareTitle')}
        subtitle={t('vizDesigns.compareSub')}
        crumbs={[
          { label: t('vizDesigns.listTitle'), href: '/account/designs' },
          { label: t('vizDesigns.compare') },
        ]}
      />
      {ids.length < 2 && <Alert tone="info">{t('vizDesigns.compareNeedTwo')}</Alert>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="design-compare">
        {designs.map((q, i) => {
          if (q.isLoading) return <ListSkeleton key={ids[i]} rows={3} />;
          if (q.isError || !q.data)
            return <ErrorState key={ids[i]} error={q.error} onRetry={() => q.refetch()} />;
          const d = q.data;
          const totals = productTotals(d.surfaces);
          let sum = 0;
          let priced = true;
          return (
            <section key={d.id} className="card flex flex-col overflow-hidden" aria-label={d.title}>
              <DesignImage url={d.thumbUrl} alt={d.title} className="aspect-[4/3] w-full" />
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold">{d.title}</h2>
                  <ModeBadge mode={d.mode} />
                </div>
                <p className="text-sm text-text-muted">{roomName(d.roomType)}</p>
                <table className="w-full text-sm">
                  <caption className="sr-only">{t('vizDesigns.compareTable', { title: d.title })}</caption>
                  <thead>
                    <tr className="text-left text-text-muted">
                      <th scope="col" className="pb-1 font-normal">
                        {t('vizDesigns.tile')}
                      </th>
                      <th scope="col" className="pb-1 text-right font-normal">
                        {t('vizDesigns.boxes')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.map((x) => {
                      const p = detail.get(x.productId)?.card;
                      const price = p?.pricePerBox ?? 0;
                      if (price > 0) sum += price * x.boxes;
                      else priced = false;
                      return (
                        <tr key={x.productId} className="border-t border-border align-top">
                          <td className="py-1.5 pr-2">
                            {p ? (
                              <Link href={`/marketplace/${p.slug}`} className="font-semibold hover:underline">
                                {f.tx(p.name)}
                              </Link>
                            ) : (
                              <span className="text-text-muted">{t('vizDesigns.productGone')}</span>
                            )}
                            <span className="block text-xs text-text-muted">
                              {x.surfaces.map(surfaceName).join(', ')}
                              {p?.size ? ` · ${p.size}` : ''}
                            </span>
                          </td>
                          <td className="py-1.5 text-right tabular-nums">{f.num(x.boxes)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="text-sm">
                  {sum > 0 ? (
                    <>
                      <span className="font-semibold">
                        {t('vizDesigns.estimate', { cost: f.money(sum) })}
                      </span>
                      {!priced && (
                        <span className="block text-xs text-text-muted">{t('vizDesigns.somePrices')}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-text-muted">{t('vizDesigns.noPrices')}</span>
                  )}
                </p>
                <div className="mt-auto grid gap-2">
                  <ConvertActions totals={totals} title={d.title} />
                  <Button variant="ghost" asChild>
                    <Link href={`/visualizer?design=${encodeURIComponent(d.id)}`}>
                      <Pencil />
                      {t('vizDesigns.open')}
                    </Link>
                  </Button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-text-muted">{t('vizDesigns.compareNote')}</p>
    </div>
  );
}
