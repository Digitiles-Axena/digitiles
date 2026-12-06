import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { contentService } from '@/services/content';
import { PageHeader } from '@/components/domain/blocks';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { Badge } from '@/components/ui/badge';
import { Link } from '@/i18n/navigation';
import { formatDate, formatNumber, type AppLocale } from '@/domain/format';
import { tx } from '@/lib/utils';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return { title: t('guide.title'), description: t('guide.subtitle') };
}

export default async function GuidePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;
  const t = await getTranslations();
  const posts = await contentService.posts().catch(() => null);
  const items = (posts?.items ?? []).filter((p) => p.kind !== 'faq');
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('guide.title')}
        subtitle={t('guide.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('guide.title') }]}
      />
      {items.length === 0 ? (
        <p className="text-text-muted">{t('states.empty')}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/guide/${p.slug}`} className="card block overflow-hidden hover:border-primary">
                <div className="h-32">
                  <TileSwatch swatch={p.swatch} seed={p.id} />
                </div>
                <div className="space-y-1 p-4">
                  <Badge tone="neutral">{t(`guide.kind.${p.kind}`)}</Badge>
                  <p className="font-semibold">{tx(p.title, l)}</p>
                  <p className="text-sm text-text-muted">{tx(p.excerpt, l)}</p>
                  <p className="text-xs text-text-muted">
                    {formatDate(p.publishedAt, l)} •{' '}
                    {t('guide.readMinutes', { n: formatNumber(p.readMinutes, l) })}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
