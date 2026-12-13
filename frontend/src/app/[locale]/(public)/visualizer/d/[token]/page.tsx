'use client';
import * as React from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ImageIcon, Link2Off, Sparkles } from 'lucide-react';
import type { SurfaceId } from '@/domain/room';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { designService } from '@/services/designs';
import { ApiError } from '@/services/http';
import { PageHeader } from '@/components/domain/blocks';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useRoomName } from '@/components/visualizer/room/room-panel';

/** What a share link shows: the rendered picture and the tiles used. Never the room photo or who shared it. */
export default function SharedDesignPage() {
  const t = useTranslations();
  const f = useFormat();
  const roomName = useRoomName();
  const { token } = useParams<{ token: string }>();
  const q = useQuery({
    queryKey: ['shared-design', token],
    queryFn: () => designService.shared(token),
    retry: false,
  });
  const [imgFailed, setImgFailed] = React.useState(false);
  const surfaceName = (id: SurfaceId) => t(`viz3d.surfaces.${id}`);

  if (q.isLoading)
    return (
      <div className="container pb-20 pt-6">
        <ListSkeleton />
      </div>
    );
  if (q.isError)
    return (
      <div className="container pb-20 pt-6">
        {q.error instanceof ApiError && q.error.code === 'NOT_FOUND' ? (
          <EmptyState
            icon={Link2Off}
            title={t('vizDesigns.sharedGoneTitle')}
            body={t('vizDesigns.sharedGone')}
            action={
              <Button asChild>
                <Link href="/visualizer">{t('vizDesigns.tryOwn')}</Link>
              </Button>
            }
          />
        ) : (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        )}
      </div>
    );
  const d = q.data!;
  const first = d.products[0];
  const tryHref = `/visualizer?${new URLSearchParams({
    ...(first ? { product: first.slug } : {}),
    room: d.roomType,
  }).toString()}`;
  return (
    <div className="container pb-20 pt-6" data-testid="shared-design">
      <PageHeader
        title={d.title}
        subtitle={`${roomName(d.roomType)} · ${t(`vizDesigns.modes.${d.mode}`)}`}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('vizDesigns.sharedCrumb') }]}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          {d.imageUrl && !imgFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
            <img
              src={d.imageUrl}
              alt={t('vizDesigns.sharedImageAlt', { title: d.title })}
              className="w-full rounded-card border border-border"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-card border border-border bg-fill-subtle text-text-muted">
              <ImageIcon className="size-10" aria-hidden />
            </div>
          )}
          <p className="mt-2 text-sm text-text-muted">{t('viz.disclaimer')}</p>
        </div>
        <aside className="space-y-4">
          <section className="card space-y-3 p-4">
            <h2 className="font-semibold">{t('vizDesigns.tilesUsed')}</h2>
            <ul className="space-y-3">
              {d.products.map((p) => (
                <li key={p.id} className="border-t border-border pt-3 first:border-0 first:pt-0">
                  <Link href={`/marketplace/${p.slug}`} className="font-semibold hover:underline">
                    {f.tx(p.name)}
                  </Link>
                  <p className="text-sm text-text-muted">{[p.brand, p.size].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1 text-sm">
                    {p.surfaces.map((s) => (
                      <Badge key={s} tone="outline">
                        {surfaceName(s)}
                      </Badge>
                    ))}
                    <span className="text-text-muted">
                      {t('vizDesigns.boxesInRoom', { n: f.num(p.quantityBoxes) })}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-xs text-text-muted">{t('vizDesigns.sharedQtyNote')}</p>
          </section>
          <section className="card space-y-3 p-4">
            <h2 className="font-semibold">{t('vizDesigns.tryTitle')}</h2>
            <p className="text-sm text-text-muted">{t('vizDesigns.tryBody')}</p>
            <Button asChild block>
              <Link href={tryHref} data-testid="shared-try">
                <Sparkles />
                {t('vizDesigns.tryOwn')}
              </Link>
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}
