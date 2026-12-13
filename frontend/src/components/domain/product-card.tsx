'use client';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { BadgeCheck, Eye, Heart } from 'lucide-react';
import type { ProductCard as Card } from '@/contracts';
import { Link, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { useFormat } from '@/hooks/use-format';
import { useSaved, useToggleSaved } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useToast } from '@/components/ui/feedback';
import { TileSwatch } from './tile-swatch';
import { cn } from '@/lib/utils';
import { productPhoto } from '@/lib/product-photos';

/** Figma 01/02 card: size, brand, name, verified seller + stock note, coverage line, BDT price, কোটেশন চান, save heart. */
export function ProductCard({ p, layout = 'grid' }: { p: Card; layout?: 'grid' | 'list' }) {
  const t = useTranslations();
  const f = useFormat();
  const unitKey = `units.${p.unit}` as 'units.box';
  const photo = productPhoto(p.id);
  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('card group relative flex overflow-hidden', layout === 'grid' ? 'flex-col' : 'flex-row')}
      data-testid="product-card"
    >
      <Link
        href={`/marketplace/${p.slug}`}
        className={cn(
          'relative block shrink-0 overflow-hidden bg-fill-subtle',
          layout === 'grid' ? 'h-32 md:h-40' : 'h-auto w-32',
        )}
        // The same link as the product name below: hidden from screen readers and the tab order, so each card is
        // announced once.
        tabIndex={-1}
        aria-hidden
      >
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <TileSwatch
            swatch={p.swatch}
            seed={p.id}
            className="transition-transform duration-300 group-hover:scale-105"
          />
        )}
        <span className="absolute left-2.5 top-2.5 rounded-pill bg-card/95 px-2.5 py-1 text-xs font-semibold text-text">
          {f.digits(p.size)}
        </span>
        <span className="absolute bottom-2.5 right-2.5 max-w-[70%] truncate rounded-[5px] bg-navy px-2 py-1 text-2xs font-semibold text-white">
          {p.brand}
        </span>
      </Link>
      <SaveHeart product={p} />
      <div className="flex min-w-0 flex-1 flex-col p-3 md:p-3.5">
        <h3 className="line-clamp-2 text-base font-semibold">
          <Link href={`/marketplace/${p.slug}`} className="hover:text-primary">
            {f.tx(p.name)}
          </Link>
        </h3>
        <p className="mt-1 flex items-center gap-1 text-xs font-medium text-success-fg">
          {p.sellerVerified && <BadgeCheck className="size-3.5" aria-hidden />}
          {p.sellerVerified ? t('product.verifiedSeller') : p.sellerName} •{' '}
          {p.inStock ? t('product.inStock') : t('product.outOfStock')}
        </p>
        <p className="mt-1 text-xs text-text-muted">
          {p.unit === 'box'
            ? t('product.coverage', { sqft: f.num(p.coveragePerBoxSqft) })
            : t('product.perUnit', { unit: t(unitKey) })}
        </p>
        {p.visualizer && (
          <Link
            href={`/visualizer?product=${encodeURIComponent(p.id)}`}
            className="mt-1 inline-flex min-h-[32px] items-center gap-1 self-start text-xs font-semibold text-primary underline-offset-2 hover:underline max-md:min-h-[44px]"
            aria-label={t('viewInRoom.cardActionLabel', { name: f.tx(p.name) })}
            data-testid="card-view-in-room"
          >
            <Eye className="size-3.5" aria-hidden />
            {t('viewInRoom.cardAction')}
          </Link>
        )}
        <div className="mt-auto pt-2">
          <div className="border-t border-border pt-2">
            <p className="text-md font-bold text-primary">
              {f.money(p.pricePerBox)}{' '}
              <span className="text-xs font-normal text-text-muted">/ {t(unitKey)}</span>
            </p>
            <p className="text-2xs text-text-muted">
              {t('product.vatNote', { rate: f.num(p.vatRateBps / 100) })}
            </p>
          </div>
          <QuoteButton slug={p.slug} productId={p.id} />
        </div>
      </div>
    </motion.article>
  );
}

function QuoteButton({ productId }: { slug: string; productId: string }) {
  const t = useTranslations();
  const router = useRouter();
  return (
    <Button block size="sm" className="mt-2" onClick={() => router.push(`/rfq/new?product=${productId}`)}>
      {t('product.requestQuote')}
    </Button>
  );
}

export function SaveHeart({
  product,
  className,
}: {
  product: Pick<Card, 'id' | 'name' | 'swatch' | 'slug'>;
  className?: string;
}) {
  const t = useTranslations();
  const { signedIn } = useSession();
  const saved = useSaved();
  const toggle = useToggleSaved();
  const toast = useToast();
  const router = useRouter();
  const isSaved = !!saved.data?.items.some((s) => s.kind === 'product' && s.refId === product.id);
  return (
    <button
      type="button"
      aria-pressed={isSaved}
      aria-label={isSaved ? t('actions.unsave') : t('actions.save')}
      onClick={() => {
        if (!signedIn) {
          router.push(`/login?next=/marketplace/${product.slug}`);
          return;
        }
        toggle.mutate(
          {
            refId: product.id,
            kind: 'product',
            title: product.name,
            swatch: product.swatch,
            href: `/marketplace/${product.slug}`,
          },
          {
            onSuccess: (r) =>
              toast({ tone: 'success', title: r.saved ? t('toast.saved') : t('toast.unsaved') }),
          },
        );
      }}
      className={cn(
        'absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-card/95 text-text shadow-sm transition hover:text-danger max-md:size-11',
        isSaved && 'text-danger',
        className,
      )}
    >
      <Heart className={cn('size-4', isSaved && 'fill-current')} aria-hidden />
    </button>
  );
}
