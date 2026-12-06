import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { Link } from '@/i18n/navigation';
import type { Swatch } from '@/contracts';

const LOOKS: [string, string, Swatch][] = [
  ['calm-bath', 'bathroom', { base: '#5FA8B8', accent: '#FFFFFF', pattern: 'mosaic' }],
  ['warm-living', 'living', { base: '#C49A6C', accent: '#8B4A1E', pattern: 'wood' }],
  ['marble-hall', 'living', { base: '#F1EFEA', accent: '#B9B3A8', pattern: 'marble' }],
  ['terrazzo-kitchen', 'kitchen', { base: '#E8E3DA', accent: '#A0563F', pattern: 'terrazzo' }],
  ['stone-balcony', 'balcony', { base: '#4A4F57', accent: '#9A9EA3', pattern: 'stone' }],
  ['brick-outdoor', 'outdoor', { base: '#A0563F', accent: '#E8E3DA', pattern: 'brick' }],
];

export default async function InspirationPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('inspiration.title')}
        subtitle={t('inspiration.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('inspiration.title') }]}
      />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LOOKS.map(([k, space, sw]) => (
          <li key={k}>
            <Link
              href={`/marketplace?space=${space}&design=${sw.pattern}`}
              className="group relative block h-56 overflow-hidden rounded-card border border-border"
            >
              <TileSwatch
                swatch={sw}
                seed={k}
                tileSize={70}
                className="transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/80 to-transparent p-4 text-white">
                <span className="block font-semibold">{t(`inspiration.looks.${k}`)}</span>
                <span className="text-sm opacity-90">{t(`taxonomy.space.${space}`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
