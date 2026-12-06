'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { FileText, Layers, ShoppingCart, Eye, Phone } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import type { ProductDetail } from '@/contracts';
import { useFormat } from '@/hooks/use-format';
import { useSession } from '@/hooks/use-session';
import { useAddToCart } from '@/hooks/use-api';
import { directoryService } from '@/services/catalog';
import { calculate, parseTileSize, defaultWastage } from '@/domain/calculator';
import { selectLot, totalStock } from '@/domain/lots';
import { Link, useRouter, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input, Select, Label } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { SaveHeart } from '@/components/domain/product-card';
import { finishLabel } from '@/lib/geo';

export function BuyBox({ d }: { d: ProductDetail }) {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const { signedIn, has } = useSession();
  const p = d.product;
  const [variantId, setVariantId] = React.useState(p.variants[0].id);
  const v = p.variants.find((x) => x.id === variantId) ?? p.variants[0];
  const [area, setArea] = React.useState('');
  const [boxes, setBoxes] = React.useState(1);
  const size = parseTileSize(v.size);
  const calc = React.useMemo(() => {
    const a = Number(area);
    if (!a || !size) return null;
    return calculate({
      unit: 'ft',
      length: a,
      width: 1,
      deductions: 0,
      tileWidthMm: size.w,
      tileLengthMm: size.l,
      piecesPerBox: v.piecesPerBox,
      wastagePct: defaultWastage('straight'),
    });
  }, [area, size, v.piecesPerBox]);
  React.useEffect(() => {
    if (calc) setBoxes(calc.boxes);
  }, [calc]);
  const lot = selectLot(v.lots, boxes);
  const stock = totalStock(v.lots);
  const add = useAddToCart();
  const contact = useMutation({ mutationFn: () => directoryService.partnerContact(d.partner.id) });
  const requireSignIn = () => router.push(`/login?next=${encodeURIComponent(pathname)}`);

  return (
    <div className="card space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xl font-bold text-primary">
            {f.money(v.pricePerBox)}
            <span className="text-base font-normal text-text-muted"> / {t(`units.${v.unit}`)}</span>
          </p>
          <p className="text-sm text-text-muted">
            {t('product.vatNote', { rate: f.num(v.vatRateBps / 100) })}
          </p>
        </div>
        <SaveHeart product={{ id: p.id, name: p.name, swatch: p.swatch, slug: p.slug }} />
      </div>
      {p.variants.length > 1 && (
        <div>
          <Label htmlFor="variant">{t('product.variant')}</Label>
          <Select id="variant" value={variantId} onChange={(e) => setVariantId(e.target.value)}>
            {p.variants.map((x) => (
              <option key={x.id} value={x.id}>
                {f.digits(x.size)} • {finishLabel(t, x.finish)}
              </option>
            ))}
          </Select>
        </div>
      )}
      {v.unit === 'box' && size && (
        <div className="rounded-ctl bg-fill-subtle p-3">
          <Label htmlFor="area">{t('product.areaLabel')}</Label>
          <Input
            id="area"
            type="number"
            inputMode="decimal"
            min={1}
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="500"
          />
          {calc && (
            <p className="mt-2 text-sm" aria-live="polite">
              {t('product.areaResult', {
                boxes: f.num(calc.boxes),
                tiles: f.num(calc.tiles),
                pct: f.num(defaultWastage('straight')),
              })}
            </p>
          )}
        </div>
      )}
      <div className="flex items-end gap-3">
        <div className="w-28">
          <Label htmlFor="boxes">{t('product.quantity')}</Label>
          <Input
            id="boxes"
            type="number"
            min={1}
            inputMode="numeric"
            value={boxes}
            onChange={(e) => setBoxes(Math.max(1, Number(e.target.value) || 1))}
          />
        </div>
        <p className="pb-2 text-base">
          {t('product.subtotal')}: <strong>{f.money(v.pricePerBox * boxes)}</strong>
        </p>
      </div>
      <div className="rounded-ctl border border-border p-3 text-sm" data-testid="lot-status">
        <p className="flex items-center gap-2 font-semibold">
          <Layers className="size-4 text-primary" aria-hidden />
          {t('product.lotTitle')}
        </p>
        {lot.ok ? (
          <p className="mt-1 text-success-fg">
            {t('product.lotOk', { lot: lot.lot.lotNo, shade: lot.lot.shadeCode, n: f.num(lot.available) })}
          </p>
        ) : (
          <p className="mt-1 text-warning-fg">{t('product.lotNone', { n: f.num(lot.largestAvailable) })}</p>
        )}
        <p className="mt-1 text-text-muted">{t('product.totalStock', { n: f.num(stock) })}</p>
      </div>
      <div className="grid gap-2">
        <Button block size="lg" asChild>
          <Link href={`/rfq/new?product=${p.id}&qty=${boxes}&unit=box`}>
            <FileText />
            {t('product.requestQuote')}
          </Link>
        </Button>
        <Button
          block
          variant="secondary"
          disabled={!lot.ok}
          loading={add.isPending}
          onClick={() => {
            if (!signedIn) return requireSignIn();
            if (!has('customer')) return toast({ tone: 'error', title: t('product.customerOnly') });
            add.mutate(
              { productId: p.id, variantId: v.id, boxes },
              {
                onSuccess: () => toast({ tone: 'success', title: t('toast.addedToCart') }),
                onError: () => toast({ tone: 'error', title: t('states.error') }),
              },
            );
          }}
        >
          <ShoppingCart />
          {t('product.addToCart')}
        </Button>
        <Button block variant="ghost" asChild>
          <Link href={`/visualizer?product=${p.id}`}>
            <Eye />
            {t('product.visualize')}
          </Link>
        </Button>
      </div>
      <div className="border-t border-border pt-3 text-sm">
        <p className="flex items-center gap-2 font-semibold">
          {d.partner.name}
          {d.partner.verification === 'approved' && (
            <Badge tone="verified" icon>
              {t('trust.verified')}
            </Badge>
          )}
        </p>
        {signedIn ? (
          contact.data?.contact ? (
            <p className="mt-1">{contact.data.contact.phone}</p>
          ) : (
            <Button variant="link" size="sm" loading={contact.isPending} onClick={() => contact.mutate()}>
              <Phone />
              {t('product.showContact')}
            </Button>
          )
        ) : (
          <p className="mt-1 text-text-muted">
            {t('product.contactSignIn')}{' '}
            <Link className="font-semibold text-primary" href={`/login?next=${encodeURIComponent(pathname)}`}>
              {t('auth.login')}
            </Link>
          </p>
        )}
        {contact.data && !contact.data.contact && (
          <Alert tone="info" className="mt-2">
            {t('product.contactHidden')}
          </Alert>
        )}
      </div>
    </div>
  );
}
