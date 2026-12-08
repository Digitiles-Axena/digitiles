'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, ChevronLeft, ChevronRight, ImageUp, Play } from 'lucide-react';
import type { PromoBanner, ProductCard as Card } from '@/contracts';
import type { z } from 'zod';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/hooks/use-format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { ProductCard } from '@/components/domain/product-card';
import { cn } from '@/lib/utils';

export function PromoStrip({ promos }: { promos: z.infer<typeof PromoBanner>[] }) {
  const f = useFormat();
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    if (promos.length < 2) return;
    const id = setInterval(() => setI((x) => (x + 1) % promos.length), 4500);
    return () => clearInterval(id);
  }, [promos.length]);
  if (!promos.length) return null;
  const p = promos[i];
  return (
    <div className="relative h-10 overflow-hidden rounded-ctl bg-primary-tint" aria-live="polite">
      <AnimatePresence mode="wait">
        <motion.div
          key={p.id}
          initial={{ y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -16, opacity: 0 }}
          className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm font-semibold text-primary"
        >
          <Link href={p.href} className="truncate hover:underline">
            {f.tx(p.text)} →
          </Link>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Horizontal, keyboard-scrollable carousel. */
export function Carousel({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:-mx-0 md:px-0 [&>*]:snap-start"
    >
      {children}
    </div>
  );
}

export function ProductCarousel({ items, label }: { items: Card[]; label: string }) {
  return (
    <Carousel label={label}>
      {items.map((p) => (
        <div key={p.id} className="w-[46%] shrink-0 sm:w-[31%] lg:w-[23%]">
          <ProductCard p={p} />
        </div>
      ))}
    </Carousel>
  );
}

/** Search by image — staged (Phase 3). Never implies it works (Section 1). */
export function ImageSearchTeaser() {
  const t = useTranslations();
  const router = useRouter();
  return (
    <div className="card grid gap-5 overflow-hidden p-5 md:grid-cols-2 md:p-8">
      <div>
        <span className="mb-2 inline-block rounded-pill bg-warning-tint px-3 py-1 text-xs font-semibold text-warning-fg">
          {t('staged.badge')}
        </span>
        <h2 className="text-lg">{t('home.imageSearch.title')}</h2>
        <p className="mt-1 text-sm text-text-muted">{t('home.imageSearch.body')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => router.push('/image-search')}>
            <ImageUp />
            {t('home.imageSearch.upload')}
          </Button>
          <Button variant="secondary" onClick={() => router.push('/image-search?capture=1')}>
            <Camera />
            {t('home.imageSearch.capture')}
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2" aria-hidden>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="h-24 overflow-hidden rounded-ctl md:h-32">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/photo-match/${n}.jpg`}
              alt=""
              width={480}
              height={320}
              loading="lazy"
              className="size-full object-cover"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

const REELS = [
  {
    id: 'r1',
    by: 'Gulshan Tiles Gallery',
    title: { bn: 'স্ট্যাচুয়ারিও লিভিং রুম', en: 'Statuario living room' },
    slug: 'rak-statuario-marble-800',
    swatch: { base: '#F1EFEA', accent: '#9C978E', pattern: 'marble' as const },
  },
  {
    id: 'r2',
    by: 'Rafiqul Islam',
    title: { bn: 'হেরিংবোন উড ফ্লোর', en: 'Herringbone wood floor' },
    slug: 'dbl-natural-wood-grain',
    swatch: { base: '#8B4A1E', accent: '#6A3514', pattern: 'wood' as const },
  },
  {
    id: 'r3',
    by: 'Sylhet Tiles Point',
    title: { bn: 'অ্যান্টি-স্কিড ছাদ', en: 'Anti-skid rooftop' },
    slug: 'greatwall-slate-rustic',
    swatch: { base: '#4A4F57', accent: '#2F343B', pattern: 'stone' as const },
  },
  {
    id: 'r4',
    by: 'Uttara Tile Studio',
    title: { bn: 'মোজাইক বাথরুম', en: 'Mosaic bathroom' },
    slug: 'greatwall-aqua-mosaic',
    swatch: { base: '#5FA8B8', accent: '#2E7D8F', pattern: 'mosaic' as const },
  },
  {
    id: 'r5',
    by: 'Narayanganj Ceramic Depot',
    title: { bn: 'ব্রিক ফিচার ওয়াল', en: 'Brick feature wall' },
    slug: 'padma-red-brick-cladding',
    swatch: { base: '#A0563F', accent: '#7A3E2C', pattern: 'brick' as const },
  },
];

/** Shop by reels — tagged short videos. Video hosting is not integrated yet, so the player shows a clear placeholder. */
export function Reels() {
  const t = useTranslations();
  const f = useFormat();
  const [open, setOpen] = React.useState<(typeof REELS)[number] | null>(null);
  return (
    <>
      <Carousel label={t('home.sections.reels')}>
        {REELS.map((r) => (
          <button
            key={r.id}
            onClick={() => setOpen(r)}
            className="relative h-72 w-44 shrink-0 overflow-hidden rounded-card border border-border text-left md:h-80 md:w-52"
            aria-label={`${f.tx(r.title)} — ${t('home.reels.play')}`}
          >
            <TileSwatch swatch={r.swatch} seed={r.id} />
            <span className="absolute inset-0 bg-gradient-to-t from-navy/80 via-transparent to-transparent" />
            <span className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-card/90 text-primary">
              <Play className="size-5 fill-current" />
            </span>
            <span className="absolute inset-x-3 bottom-3 text-white">
              <span className="block text-sm font-semibold">{f.tx(r.title)}</span>
              <span className="text-2xs opacity-80">{r.by}</span>
            </span>
          </button>
        ))}
      </Carousel>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        {open && (
          <DialogContent title={f.tx(open.title)} description={open.by} closeLabel={t('actions.close')}>
            <div className="relative mx-auto aspect-[9/16] max-h-[60vh] overflow-hidden rounded-card">
              <TileSwatch swatch={open.swatch} seed={open.id} />
              <p className="absolute inset-x-0 bottom-0 bg-navy/70 p-3 text-center text-sm text-white">
                {t('home.reels.placeholder')}
              </p>
            </div>
            <Button asChild block className="mt-4">
              <Link href={`/marketplace/${open.slug}`}>{t('home.reels.taggedProduct')}</Link>
            </Button>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

export function TestimonialRotator({
  items,
}: {
  items: { name: string; place: string; body: { bn: string; en: string }; video?: boolean }[];
}) {
  const f = useFormat();
  const t = useTranslations();
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {items.map((it, i) => (
        <figure key={i} className={cn('card p-5', it.video && 'relative overflow-hidden')}>
          {it.video && (
            <span className="mb-3 inline-flex items-center gap-1 rounded-pill bg-fill-subtle px-2.5 py-1 text-2xs font-semibold">
              <Play className="size-3" />
              {t('home.testimonials.video')}
            </span>
          )}
          <blockquote className="text-base">“{f.tx(it.body)}”</blockquote>
          <figcaption className="mt-3 text-sm text-text-muted">
            — {it.name}, {it.place}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

const HERO_SLIDES = [
  {
    id: 'h1',
    src: '/home/tile-collection.jpg',
    href: '/marketplace',
    title: { bn: 'সব ধরনের টাইলসের কালেকশন', en: 'Every kind of tile, in one place' },
    body: {
      bn: 'রঙ, ডিজাইন ও ফিনিশ — পাশাপাশি দেখে বেছে নিন।',
      en: 'Compare colours, designs and finishes side by side.',
    },
  },
  {
    id: 'h2',
    src: '/home/faisal-waheed-NWG-vYPZDoM-unsplash.jpg',
    href: '/marketplace?design=mosaic',
    title: { bn: 'নকশা করা ওয়াল টাইলস', en: 'Patterned wall tiles' },
    body: { bn: 'রান্নাঘর ও বাথরুমের দেয়ালে নতুন রূপ দিন।', en: 'Give kitchen and bathroom walls a fresh look.' },
  },
  {
    id: 'h3',
    src: '/home/sayless-studios-pKEfp-AAdS4-unsplash.jpg',
    href: '/visualizer',
    title: { bn: 'আপনার ঘরে কেমন দেখাবে', en: 'See how it looks in your room' },
    body: { bn: 'কেনার আগে ফ্লোরে টাইলস সাজিয়ে দেখুন।', en: 'Try tiles on your floor before you buy.' },
  },
  {
    id: 'h4',
    src: '/home/onur-can-elma-CQQfUVOYum4-unsplash.jpg',
    href: '/marketplace',
    title: {
      bn: 'মার্বেল টাইলস',
      en: 'Imported marble tiles',
    },
    body: {
      bn: 'আপনার ঘরের জন্য সুন্দর টাইলস।',
      en: 'Discover beautiful tiles for your home.',
    },
  },
];

/** Swipeable photo banner for the home page. Native scroll-snap, so touch, trackpad and keyboard swiping all work. */
export function HeroSlider() {
  const f = useFormat();
  const t = useTranslations();
  const trackRef = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  const goTo = React.useCallback((index: number, smooth = true) => {
    const el = trackRef.current;
    const slide = el?.children[index] as HTMLElement | undefined;
    if (!el || !slide) return;
    el.scrollTo({
      left: slide.offsetLeft - (el.clientWidth - slide.clientWidth) / 2,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  const onScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const center = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((c, i) => {
      const s = c as HTMLElement;
      const d = Math.abs(s.offsetLeft + s.clientWidth / 2 - center);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    setActive(best);
  };

  React.useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => goTo((active + 1) % HERO_SLIDES.length), 5000);
    return () => clearInterval(id);
  }, [active, paused, goTo]);

  const step = (dir: 1 | -1) => goTo((active + dir + HERO_SLIDES.length) % HERO_SLIDES.length);

  return (
    <div
      className="relative"
      role="region"
      aria-roledescription="carousel"
      aria-label={f.tx({ bn: 'টাইলসের ছবি', en: 'Tile photos' })}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div
        ref={trackRef}
        onScroll={onScroll}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 [scrollbar-width:none] md:mx-0 md:gap-4 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {HERO_SLIDES.map((s, i) => (
          <Link
            key={s.id}
            href={s.href}
            aria-roledescription="slide"
            aria-label={`${i + 1} / ${HERO_SLIDES.length}: ${f.tx(s.title)}`}
            className={cn(
              'group relative h-[240px] w-[86%] shrink-0 snap-center overflow-hidden rounded-card border border-border sm:h-[320px] md:w-[72%] lg:h-[400px]',
              'transition-opacity duration-calm',
              i === active ? 'opacity-100' : 'opacity-70',
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={s.src}
              alt={f.tx(s.title)}
              draggable={false}
              loading={i === 0 ? 'eager' : 'lazy'}
              className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-navy/80 via-navy/10 to-transparent" />
            <span className="absolute inset-x-4 bottom-4 text-white md:inset-x-6 md:bottom-6">
              <span className="block text-lg font-bold md:text-xl">{f.tx(s.title)}</span>
              <span className="mt-1 block text-sm opacity-90">{f.tx(s.body)}</span>
            </span>
          </Link>
        ))}
      </div>

      <button
        type="button"
        onClick={() => step(-1)}
        aria-label={t('actions.prev')}
        className="absolute left-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-card/90 text-text shadow-overlay hover:bg-card md:grid"
      >
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => step(1)}
        aria-label={t('actions.next')}
        className="absolute right-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-card/90 text-text shadow-overlay hover:bg-card md:grid"
      >
        <ChevronRight className="size-5" aria-hidden />
      </button>

      <div className="mt-3 flex justify-center gap-2">
        {HERO_SLIDES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`${i + 1} / ${HERO_SLIDES.length}`}
            aria-current={i === active}
            className={cn(
              'h-2 rounded-pill transition-all duration-calm',
              i === active ? 'w-6 bg-primary' : 'w-2 bg-border hover:bg-text-muted',
            )}
          />
        ))}
      </div>
    </div>
  );
}
