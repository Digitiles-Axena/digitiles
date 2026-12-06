import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { contentService } from '@/services/content';
import { PageHeader } from '@/components/domain/blocks';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { formatDate, formatNumber, type AppLocale } from '@/domain/format';
import { tx } from '@/lib/utils';

const load = (slug: string) => contentService.post(slug).catch(() => null);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await load(slug);
  return p
    ? { title: tx(p.title, locale), description: tx(p.excerpt, locale) }
    : { title: 'Not found', robots: { index: false } };
}

export default async function PostPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;
  const t = await getTranslations();
  const p = await load(slug);
  if (!p) notFound();
  // Body is plain text (never HTML); paragraphs are split on blank lines.
  return (
    <article className="container max-w-3xl pb-20 pt-6">
      <PageHeader
        title={tx(p.title, l)}
        subtitle={`${formatDate(p.publishedAt, l)} • ${t('guide.readMinutes', { n: formatNumber(p.readMinutes, l) })}`}
        crumbs={[
          { label: t('nav.home'), href: '/' },
          { label: t('guide.title'), href: '/guide' },
          { label: tx(p.title, l) },
        ]}
      />
      <div className="mb-6 h-48 overflow-hidden rounded-card border border-border">
        <TileSwatch swatch={p.swatch} seed={p.id} tileSize={70} />
      </div>
      <p className="text-md font-semibold">{tx(p.excerpt, l)}</p>
      <div className="mt-4 space-y-4 text-base leading-relaxed">
        {tx(p.body, l)
          .split(/\n\s*\n/)
          .map((para, i) => (
            <p key={i}>{para}</p>
          ))}
      </div>
    </article>
  );
}
