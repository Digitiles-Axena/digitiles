'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Box, Camera, Smartphone } from 'lucide-react';
import type { ProductCard } from '@/contracts';
import { checkLiveAr } from '@/lib/live-ar';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toVizProduct } from '../room/viz-products';

/**
 * True when the visualizer can show this product: an approved texture, or a tile (by category) with a readable
 * size, drawn as a labelled illustration. Other products (cement, basins…) have no "view in your room".
 */
export function canVisualize(card: ProductCard | undefined, categorySlug: string): card is ProductCard {
  if (!card) return false;
  if (card.visualizer) return true;
  return /tile/i.test(categorySlug) && toVizProduct(card) !== null;
}

/** Live AR is offered only where the browser says it can run it (checked once, after the page has loaded). */
function useLiveAr(): boolean {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    void checkLiveAr().then((r) => alive && setReady(r === 'ready'));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

/** The product page's way into the visualizer: the customer's own photo first, then a 3D room or live AR. */
export function ViewInRoom({ card }: { card: ProductCard }) {
  const t = useTranslations();
  const ar = useLiveAr();
  const q = `product=${encodeURIComponent(card.id)}`;
  return (
    <div className="space-y-2" data-testid="view-in-room">
      <Button block variant="secondary" asChild>
        <Link href={`/visualizer?${q}&mode=photo`} data-testid="view-in-room-photo">
          <Camera />
          {t('viewInRoom.title')}
        </Link>
      </Button>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
        <Link
          href={`/visualizer?${q}`}
          className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline max-md:min-h-[44px]"
          data-testid="view-in-room-3d"
        >
          <Box className="size-4" aria-hidden />
          {t('viewInRoom.room3d')}
        </Link>
        {ar && (
          <Link
            href={`/visualizer/ar?${q}`}
            className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline max-md:min-h-[44px]"
            data-testid="view-in-room-ar"
          >
            <Smartphone className="size-4" aria-hidden />
            {t('viewInRoom.ar')}
          </Link>
        )}
      </div>
      <p className="text-center text-xs text-text-muted">
        {card.visualizer ? (
          <Badge tone="verified" icon>
            {t('viz3d.photoBadge')}
          </Badge>
        ) : (
          t('viewInRoom.illustration')
        )}
      </p>
    </div>
  );
}
