import type { Metadata } from 'next';
import { dealerLogo } from '@/lib/dealer-logos';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  ArrowRight,
  BadgeCheck,
  Box,
  Calculator,
  Eye,
  Layers,
  Receipt,
  Sparkles,
  Store,
  UserRound,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { catalogService, directoryService } from '@/services/catalog';
import { contentService } from '@/services/content';
import { ProductCard } from '@/components/domain/product-card';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { Section } from '@/components/domain/blocks';
import { SearchBox } from '@/components/layout/search';
import { CallbackForm } from '@/components/domain/callback-form';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ImageSearchTeaser,
  ProductCarousel,
  PromoStrip,
  Reels,
  TestimonialRotator,
  Carousel,
  HeroSlider,
} from '@/components/home/client-bits';
import { formatMoney, formatNumber, type AppLocale } from '@/domain/format';
import { districtName } from '@/lib/geo';
import { tx } from '@/lib/utils';

export const revalidate = 60;

// Photos in public/categories/<slug>.jpg; other categories fall back to a swatch.
const CATEGORY_IMAGES = new Set([
  'floor-tiles',
  'wall-tiles',
  'cement-mortar',
  'adhesive-grout',
  'sanitary-ware',
  'stone-brick-cladding',
  'wall-panels',
  'installation-accessories',
]);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return {
    title: t('home.title'),
    description: t('brand.description'),
    alternates: { canonical: `/${locale}`, languages: { bn: '/bn', en: '/en' } },
  };
}

const GUIDE_IMAGES = new Set(['how-many-boxes', 'shade-and-caliber', 'tile-over-tile', 'bathroom-anti-skid']);

const safe = async <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = locale as AppLocale;
  const t = await getTranslations();
  const [config, featured, trending, dealers, pros, posts, categories] = await Promise.all([
    safe(contentService.homepage()),
    safe(catalogService.products({ sort: 'relevance', pageSize: 4 })),
    safe(catalogService.trending()),
    safe(directoryService.partners({ type: 'dealer' })),
    safe(directoryService.professionals({})),
    safe(contentService.posts('guide')),
    safe(catalogService.categories()),
  ]);
  const sections = (config?.sections ?? []).filter((s) => s.visible).sort((a, b) => a.order - b.order);
  // Figma 01 shows the four named example products first.
  const FIGMA = ['pr-alpine', 'pr-greymortar', 'pr-woodgrain', 'pr-archmatt'];
  const all = await safe(catalogService.products({ pageSize: 30 }));
  const featuredItems = FIGMA.map((id) => all?.items.find((p) => p.id === id)).filter(Boolean) as NonNullable<
    typeof all
  >['items'];

  const blocks: Record<string, React.ReactNode> = {
    hero: (
      <section className="pt-6 md:pt-10" key="hero">
        <div className="mb-6">
          <HeroSlider />
        </div>
        <h1 className="text-[22px] md:text-2xl">{t('home.headline')}</h1>
        <p className="mt-1 text-base text-text-muted">{t('home.subline')}</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_420px]">
          <div className="card p-5 md:p-8">
            <h2 className="text-lg md:text-xl">{t('home.heroCard')}</h2>
            <p className="mt-1 text-sm text-text-muted">{t('home.heroCardSub')}</p>
            <SearchBox size="lg" showProButton className="mt-5" />
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                ['nav.marketplace', '/marketplace'],
                ['nav.visualize', '/visualizer'],
                ['home.findPro', '/professionals'],
                ['nav.calculator', '/calculator'],
              ].map(([k, h]) => (
                <Link
                  key={k}
                  href={h}
                  className="rounded-pill bg-fill-subtle px-4 py-1.5 text-sm font-semibold hover:bg-primary-tint hover:text-primary-on-tint"
                >
                  {t(k as 'nav.marketplace')}
                </Link>
              ))}
            </div>
            <div className="mt-4">
              <PromoStrip promos={config?.promos ?? []} />
            </div>
          </div>
          <div className="card p-5">
            <h2 className="text-md font-bold">{t('home.howTitle')}</h2>
            <p className="text-sm text-text-muted">{t('home.howSub')}</p>
            <ol className="mt-4 space-y-4">
              {(['find', 'verify', 'proceed'] as const).map((k, i) => (
                <li key={k} className="flex items-center gap-3">
                  <span className="shrink-0 rounded-pill bg-success-tint px-4 py-1.5 text-sm font-semibold text-success-fg">
                    {formatNumber(i + 1, l)}. {t(`home.how.${k}.title`)}
                  </span>
                  <span className="text-sm">{t(`home.how.${k}.body`)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    ),
    categories: (
      <Section
        key="categories"
        id="categories"
        title={t('home.sections.categories')}
        subtitle={t('home.sections.categoriesSub')}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {(categories?.items ?? []).map((c) => (
            <Link key={c.id} href={`/marketplace?category=${c.slug}`} className="card group overflow-hidden">
              <div className="aspect-[4/3] overflow-hidden">
                {CATEGORY_IMAGES.has(c.slug) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/categories/${c.slug}.jpg`}
                    alt=""
                    width={480}
                    height={360}
                    loading="lazy"
                    className="size-full object-cover transition-transform group-hover:scale-105"
                  />
                ) : (
                  <TileSwatch
                    swatch={c.swatch}
                    seed={c.id}
                    className="transition-transform group-hover:scale-105"
                  />
                )}
              </div>
              <p className="p-2.5 text-sm font-semibold">{tx(c.name, l)}</p>
            </Link>
          ))}
        </div>
        <h3 className="mb-3 mt-6 text-md font-bold">{t('home.directoryTitle')}</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['dealers', '/dealers', Store],
            ['engineers', '/professionals?profession=engineer', UserRound],
            ['contractors', '/professionals?profession=contractor', UserRound],
            ['mistri', '/professionals?profession=mistri', UserRound],
            ['skilled', '/professionals?profession=skilled_worker', UserRound],
            ['suppliers', '/suppliers', Store],
            ['manufacturers', '/manufacturers', Store],
            ['transport', '/transport', Box],
          ].map(([k, h, Icon]) => {
            const I = Icon as typeof Store;
            return (
              <Link
                key={k as string}
                href={h as string}
                className="card flex min-h-[52px] items-center gap-2 px-3 py-2.5 text-sm font-semibold hover:border-primary"
              >
                <I className="size-4 text-primary" aria-hidden />
                {t(`home.directory.${k as string}` as 'home.directory.dealers')}
              </Link>
            );
          })}
        </div>
      </Section>
    ),
    spaces: (
      <Section key="spaces" title={t('home.sections.spaces')}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              'bathroom',
              'kitchen',
              'living',
              'bedroom',
              'balcony',
              'rooftop',
              'outdoor',
              'commercial',
            ] as const
          ).map((s) => (
            <Link
              key={s}
              href={`/marketplace?space=${s}`}
              className="group relative h-28 overflow-hidden rounded-card border border-border md:h-36"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/spaces/${s}.jpg`}
                alt=""
                width={720}
                height={405}
                loading="lazy"
                className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/75 to-transparent p-3 text-base font-semibold text-white">
                {t(`taxonomy.space.${s}`)}
              </span>
            </Link>
          ))}
        </div>
      </Section>
    ),
    how: (
      <Section key="how" title={t('home.sections.how')} subtitle={t('home.promiseSub')}>
        <div className="grid gap-3 md:grid-cols-4">
          {(
            [
              ['verified', BadgeCheck],
              ['pricing', Receipt],
              ['quantity', Calculator],
              ['lot', Layers],
            ] as const
          ).map(([k, Icon]) => (
            <div key={k} className="card p-5">
              <Icon className="mb-3 size-6 text-primary" aria-hidden />
              <p className="font-bold">{t(`home.promise.${k}.title`)}</p>
              <p className="mt-1 text-sm text-text-muted">{t(`home.promise.${k}.body`)}</p>
            </div>
          ))}
        </div>
      </Section>
    ),
    design_colour: (
      <Section key="design_colour" title={t('home.sections.design_colour')}>
        <Carousel label={t('home.sections.design_colour')}>
          {(['marble', 'wood', 'stone', 'concrete', 'terrazzo', 'mosaic'] as const).map((d) => (
            <Link key={d} href={`/marketplace?design=${d}`} className="card w-36 shrink-0 overflow-hidden">
              <div className="h-24">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/designs/${d}.jpg`}
                  alt=""
                  width={432}
                  height={288}
                  loading="lazy"
                  className="size-full object-cover"
                />
              </div>
              <p className="p-2.5 text-sm font-semibold">{t(`taxonomy.design.${d}`)}</p>
            </Link>
          ))}
          {(
            [
              ['white', '#F7F7F5'],
              ['grey', '#9EA3A9'],
              ['beige', '#D9C7A7'],
              ['brown', '#8B4A1E'],
              ['black', '#2B2F36'],
              ['blue', '#5FA8B8'],
              ['green', '#A7B89E'],
            ] as const
          ).map(([c, hex]) => (
            <Link
              key={c}
              href={`/marketplace?colour=${c}`}
              className="card flex w-28 shrink-0 flex-col items-center gap-2 p-3"
            >
              <span
                className="size-14 rounded-full border border-border"
                style={{ background: hex }}
                aria-hidden
              />
              <span className="text-sm font-semibold">{t(`taxonomy.colour.${c}`)}</span>
            </Link>
          ))}
        </Carousel>
      </Section>
    ),
    featured: (
      <Section
        key="featured"
        id="featured"
        title={t('home.sections.featured')}
        action={
          <Button asChild variant="link">
            <Link href="/marketplace">
              {t('actions.viewAll')} <ArrowRight />
            </Link>
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4" data-testid="featured-products">
          {(featuredItems.length ? featuredItems : (featured?.items ?? [])).map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      </Section>
    ),
    trending: (trending?.items.length ?? 0) > 0 && (
      <Section key="trending" title={t('home.sections.trending')} subtitle={t('home.trendingSub')}>
        <ProductCarousel items={trending!.items} label={t('home.sections.trending')} />
      </Section>
    ),
    image_search: (
      <Section key="image_search" title={t('home.sections.image_search')}>
        <ImageSearchTeaser />
      </Section>
    ),
    reels: (
      <Section key="reels" title={t('home.sections.reels')} subtitle={t('home.reelsSub')}>
        <Reels />
      </Section>
    ),
    calculator: (
      <Section key="calculator" title={t('home.sections.calculator')}>
        <div className="card grid items-center gap-5 p-5 md:grid-cols-[1fr_auto] md:p-8">
          <div>
            <p className="text-base text-text-muted">{t('home.calcBody')}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {(['straight', 'offset', 'diagonal', 'herringbone'] as const).map((p) => (
                <Badge key={p} tone="neutral">
                  {t(`calc.pattern.${p}`)}
                </Badge>
              ))}
            </div>
          </div>
          <Button asChild size="lg">
            <Link href="/calculator">
              <Calculator />
              {t('home.calcCta')}
            </Link>
          </Button>
        </div>
      </Section>
    ),
    visualizer: (
      <Section key="visualizer" title={t('home.sections.visualizer')}>
        <div className="grid gap-3 md:grid-cols-3">
          {(['2d', '3d', 'ar'] as const).map((m) => (
            <Link
              key={m}
              href={m === 'ar' ? '/visualizer/ar' : `/visualizer?mode=${m}`}
              className="card group overflow-hidden"
            >
              <div className="relative aspect-video overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/visualizer/${m}.jpg`}
                  alt=""
                  width={960}
                  height={540}
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute left-3 top-3 rounded-pill bg-card px-3 py-1 text-sm font-bold">
                  {m.toUpperCase()}
                </span>
                {m === 'ar' && (
                  <span className="absolute right-3 top-3 rounded-pill bg-warning-tint px-2.5 py-1 text-2xs font-semibold text-warning-fg">
                    {t('staged.badge')}
                  </span>
                )}
              </div>
              <div className="p-4">
                <p className="flex items-center gap-2 font-semibold">
                  <Eye className="size-4 text-primary" />
                  {t(`home.viz.${m}.title`)}
                </p>
                <p className="mt-1 text-sm text-text-muted">{t(`home.viz.${m}.body`)}</p>
              </div>
            </Link>
          ))}
        </div>
      </Section>
    ),
    essentials: (
      <Section key="essentials" title={t('home.sections.essentials')}>
        <div className="grid gap-3 md:grid-cols-4">
          <Link href="/guide/tile-over-tile" className="card p-5 hover:border-primary md:col-span-2">
            <Sparkles className="mb-2 size-5 text-primary" />
            <p className="font-bold">{t('home.essentials.tot')}</p>
            <p className="mt-1 text-sm text-text-muted">{t('home.essentials.totBody')}</p>
          </Link>
          {[
            ['adhesive-grout', 'adhesive'],
            ['installation-accessories', 'spacers'],
          ].map(([slug, k]) => (
            <Link key={slug} href={`/marketplace?category=${slug}`} className="card p-5 hover:border-primary">
              <p className="font-bold">{t(`home.essentials.${k}` as 'home.essentials.adhesive')}</p>
              <p className="mt-1 text-sm text-text-muted">{t('home.essentials.shop')}</p>
            </Link>
          ))}
        </div>
      </Section>
    ),
    dealers: (
      <Section
        key="dealers"
        title={t('home.sections.dealers')}
        action={
          <Button asChild variant="link">
            <Link href="/dealers">
              {t('actions.viewAll')} <ArrowRight />
            </Link>
          </Button>
        }
      >
        <Carousel label={t('home.sections.dealers')}>
          {(dealers?.items ?? []).map((d) => (
            <Link key={d.id} href={`/dealers/${d.slug}`} className="card w-64 shrink-0 overflow-hidden">
              {dealerLogo(d.id) ? (
                <div className="h-32 border-b border-border bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={dealerLogo(d.id)!} alt="" className="size-full object-contain" />
                </div>
              ) : (
                <div className="h-20">
                  <TileSwatch swatch={d.swatch} seed={d.id} />
                </div>
              )}
              <div className="p-4">
                <p className="font-semibold">{d.name}</p>
                <p className="text-sm text-text-muted">
                  {d.area}, {districtName(d.district, l)}
                </p>
                <Badge tone="verified" icon className="mt-2">
                  {t('trust.verified')}
                </Badge>
              </div>
            </Link>
          ))}
        </Carousel>
      </Section>
    ),
    professionals: (
      <Section
        key="professionals"
        title={t('home.sections.professionals')}
        action={
          <Button asChild variant="link">
            <Link href="/professionals">
              {t('actions.viewAll')} <ArrowRight />
            </Link>
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(pros?.items ?? []).slice(0, 4).map((p) => (
            <Link key={p.id} href={`/professionals/${p.slug}`} className="card p-4 hover:border-primary">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-primary-tint font-bold text-primary-on-tint">
                  {p.name.replace('Engr. ', '').slice(0, 1)}
                </span>
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-sm text-text-muted">
                    {t(`profession.${p.profession}`)} • {t('pro.years', { n: formatNumber(p.years, l) })}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-sm">
                ★ {formatNumber(p.rating, l)} ({formatNumber(p.reviewCount, l)}) •{' '}
                {p.serviceAreas.map((d) => districtName(d, l)).join(', ')}
              </p>
            </Link>
          ))}
        </div>
      </Section>
    ),
    market: (
      <Section key="market" title={t('home.sections.market')}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(config?.stats ?? []).map((s, i) => (
            <div key={s.id} className="card p-5">
              <p
                className={`text-xl font-bold ${i === 1 ? 'text-primary' : i === 3 ? 'text-success-fg' : 'text-text'}`}
              >
                {formatNumber(s.value, l)}
                {s.suffix}
              </p>
              <p className="mt-1 text-sm text-text-muted">{tx(s.label, l)}</p>
              <p className="mt-2 text-2xs text-text-muted">
                {t('home.statSource')}: {s.source} ({s.date})
              </p>
            </div>
          ))}
        </div>
      </Section>
    ),
    testimonials: (
      <Section key="testimonials" title={t('home.sections.testimonials')}>
        <TestimonialRotator
          items={[
            {
              name: 'Nusrat J.',
              place: 'Mohammadpur',
              body: {
                bn: 'পুরো ফ্লোরে একই শেড — আগে কখনো এভাবে কিনিনি।',
                en: 'The whole floor in one shade — I never bought tiles like this before.',
              },
            },
            {
              name: 'Arif H.',
              place: 'Agrabad',
              body: {
                bn: 'তিনটি কোটেশন পাশাপাশি দেখে সিদ্ধান্ত নেওয়া সহজ হয়েছে।',
                en: 'Seeing three quotations side by side made the decision easy.',
              },
              video: true,
            },
            {
              name: 'Kamal H.',
              place: 'Gulshan',
              body: {
                bn: 'ডিলার হিসেবে ইনকোয়ারি ও স্টক এক জায়গায় পাই।',
                en: 'As a dealer I get inquiries and stock in one place.',
              },
            },
          ]}
        />
      </Section>
    ),
    ai: (
      <Section key="ai" title={t('home.sections.ai')}>
        <div className="card flex flex-col items-center gap-4 p-5 text-center md:flex-row md:gap-8 md:p-8 md:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/ai-assistant.webp"
            alt=""
            width={361}
            height={480}
            loading="lazy"
            className="h-40 w-auto shrink-0 md:h-48"
          />
          <div className="md:flex-1">
            <Badge tone="primary">{t('ai.beta')}</Badge>
            <p className="mt-2 text-base">{t('home.aiBody')}</p>
          </div>
          <Button asChild size="lg">
            <Link href="/assistant">
              <Sparkles />
              {t('home.aiCta')}
            </Link>
          </Button>
        </div>
      </Section>
    ),
    resources: (
      <Section
        key="resources"
        title={t('home.sections.resources')}
        action={
          <Button asChild variant="link">
            <Link href="/guide">
              {t('actions.viewAll')} <ArrowRight />
            </Link>
          </Button>
        }
      >
        <div className="grid gap-3 md:grid-cols-4">
          {(posts?.items ?? []).slice(0, 4).map((p) => (
            <Link key={p.id} href={`/guide/${p.slug}`} className="card overflow-hidden hover:border-primary">
              <div className="aspect-video">
                {GUIDE_IMAGES.has(p.slug) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/guides/${p.slug}.jpg`}
                    alt=""
                    width={640}
                    height={360}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <TileSwatch swatch={p.swatch} seed={p.id} />
                )}
              </div>
              <div className="p-4">
                <p className="font-semibold">{tx(p.title, l)}</p>
                <p className="mt-1 text-sm text-text-muted">
                  {t('guide.readMinutes', { n: formatNumber(p.readMinutes, l) })}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </Section>
    ),
    onboarding: (
      <Section key="onboarding" title={t('home.sections.onboarding')}>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="card p-6">
            <Store className="mb-2 size-6 text-primary" />
            <p className="text-md font-bold">{t('home.onboard.partnerTitle')}</p>
            <p className="mt-1 text-sm text-text-muted">{t('home.onboard.partnerBody')}</p>
            <Button asChild className="mt-4">
              <Link href="/register?role=partner">{t('home.onboard.partnerCta')}</Link>
            </Button>
          </div>
          <div className="card p-6">
            <UserRound className="mb-2 size-6 text-primary" />
            <p className="text-md font-bold">{t('home.onboard.proTitle')}</p>
            <p className="mt-1 text-sm text-text-muted">{t('home.onboard.proBody')}</p>
            <Button asChild className="mt-4">
              <Link href="/register?role=professional">{t('home.onboard.proCta')}</Link>
            </Button>
          </div>
        </div>
      </Section>
    ),
    callback: (
      <Section
        key="callback"
        id="callback"
        title={t('home.sections.callback')}
        subtitle={t('callback.subtitle')}
      >
        <div className="card p-5">
          <CallbackForm inline />
        </div>
      </Section>
    ),
  };

  return (
    <div className="container">
      {sections.length ? sections.map((s) => blocks[s.key] ?? null) : Object.values(blocks)}
      <p className="sr-only">{formatMoney(1650000, l)}</p>
    </div>
  );
}
