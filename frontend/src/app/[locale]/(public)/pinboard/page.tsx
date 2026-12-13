'use client';
import { useTranslations } from 'next-intl';
import { Heart, Trash2 } from 'lucide-react';
import { useSaved, useToggleSaved } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { EmptyState, GridSkeleton, Query, SignInRequired } from '@/components/domain/states';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { productPhoto } from '@/lib/product-photos';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function PinboardPage() {
  const t = useTranslations();
  const f = useFormat();
  const s = useSession();
  const saved = useSaved();
  const toggle = useToggleSaved();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('pinboard.title')}
        subtitle={t('pinboard.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('pinboard.title') }]}
      />
      {s.isLoading ? (
        <GridSkeleton />
      ) : !s.signedIn ? (
        <SignInRequired next="/pinboard" />
      ) : (
        <Query
          q={saved}
          isEmpty={(d) => d.items.length === 0}
          empty={
            <EmptyState
              icon={Heart}
              title={t('pinboard.empty')}
              body={t('pinboard.emptyBody')}
              action={
                <Button asChild>
                  <Link href="/marketplace">{t('nav.marketplace')}</Link>
                </Button>
              }
            />
          }
        >
          {(d) => (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {d.items.map((x) => (
                <li key={x.id} className="card overflow-hidden">
                  <Link href={x.href}>
                    <div className="h-32">
                      {x.kind === 'product' && productPhoto(x.refId) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={productPhoto(x.refId)!} alt="" className="size-full object-cover" />
                      ) : (
                        <TileSwatch swatch={x.swatch} seed={x.refId} />
                      )}
                    </div>
                  </Link>
                  <div className="space-y-1 p-3">
                    <Badge tone="neutral">{t(`pinboard.kind.${x.kind}`)}</Badge>
                    <Link href={x.href} className="block font-semibold hover:text-primary">
                      {f.tx(x.title)}
                    </Link>
                    <p className="text-xs text-text-muted">{f.date(x.createdAt)}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggle.mutate({ refId: x.refId, kind: x.kind })}
                    >
                      <Trash2 />
                      {t('actions.remove')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Query>
      )}
    </div>
  );
}
