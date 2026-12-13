'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, FileText, FolderOpen, Link2, Link2Off, Save, ShoppingCart } from 'lucide-react';
import type { Design } from '@/contracts';
import { MAX_TITLE, rfqHref, type ProductTotal } from '@/domain/designs';
import { useFormat } from '@/hooks/use-format';
import { useSession } from '@/hooks/use-session';
import { Link, usePathname } from '@/i18n/navigation';
import { addTotalsToCart, designService } from '@/services/designs';
import { trackViz } from '@/lib/viz-events';
import { ApiError } from '@/services/http';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';

export interface SaveRequest {
  title: string;
  /** Save a new copy even when the design was opened from a saved one. */
  asNew: boolean;
}

function errorText(e: unknown, fallback: string, tx: (v: { bn: string; en: string }) => string) {
  return e instanceof ApiError ? tx(e.text) : fallback;
}

/** Saving a design: a title, then save (or save changes / save as new for a design that was opened). */
export function SavePanel({
  saved,
  defaultTitle,
  ready,
  notReadyHint,
  onSave,
  onSaved,
}: {
  saved: Design | null;
  defaultTitle: string;
  /** False until there is something to save (e.g. tiles shown on the photo). */
  ready: boolean;
  notReadyHint?: string;
  onSave: (r: SaveRequest) => Promise<Design>;
  onSaved: (d: Design) => void;
}) {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const pathname = usePathname();
  const { signedIn } = useSession();
  const [title, setTitle] = React.useState(saved?.title ?? defaultTitle);
  React.useEffect(() => setTitle(saved?.title ?? defaultTitle), [saved?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = useMutation({
    mutationFn: onSave,
    onSuccess: (d, r) => {
      trackViz(
        'SAVE',
        d.surfaces.map((x) => x.productId),
      );
      onSaved(d);
      toast({ tone: 'success', title: r.asNew || !saved ? t('vizDesigns.saved') : t('vizDesigns.updated') });
    },
  });

  if (!signedIn)
    return (
      <Button variant="secondary" asChild>
        <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
          <Save />
          {t('viz.signInToSave')}
        </Link>
      </Button>
    );

  const trimmed = title.trim();
  const valid = trimmed.length >= 1 && trimmed.length <= MAX_TITLE;
  const save = (asNew: boolean) => m.mutate({ title: trimmed, asNew });
  return (
    <div className="space-y-2" data-testid="design-save">
      <div>
        <Label htmlFor="design-title">{t('vizDesigns.titleLabel')}</Label>
        <Input
          id="design-title"
          value={title}
          maxLength={MAX_TITLE}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={!valid}
        />
      </div>
      <div className="grid gap-2">
        <Button
          variant="secondary"
          loading={m.isPending && !m.variables?.asNew}
          disabled={!ready || !valid || m.isPending}
          onClick={() => save(false)}
        >
          <Save />
          {saved ? t('vizDesigns.saveChanges') : t('viz.save')}
        </Button>
        {saved && (
          <Button
            variant="ghost"
            loading={m.isPending && m.variables?.asNew}
            disabled={!ready || !valid || m.isPending}
            onClick={() => save(true)}
          >
            {t('vizDesigns.saveAsNew')}
          </Button>
        )}
      </div>
      {!ready && notReadyHint && <p className="text-sm text-text-muted">{notReadyHint}</p>}
      {m.isError && <Alert tone="error">{errorText(m.error, t('vizDesigns.saveFailed'), f.tx)}</Alert>}
      {saved && (
        <p className="text-sm text-text-muted">
          {t('vizDesigns.savedAs', { title: saved.title })}{' '}
          <Link
            href="/account/designs"
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            <FolderOpen className="mr-1 inline size-4" aria-hidden />
            {t('vizDesigns.myDesigns')}
          </Link>
        </p>
      )}
    </div>
  );
}

/** An unlisted link to a design; anyone with it sees the rendered picture and the tiles, never the room photo. */
export function ShareControls({
  designId,
  shareUrl,
  onChange,
  productIds = [],
}: {
  designId: string;
  shareUrl: string | null;
  onChange: (shareUrl: string | null) => void;
  /** The design's products, for the anonymous "shared" count. */
  productIds?: readonly (string | null)[];
}) {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const locale = useLocale();
  // The server's link has no language; the copied link opens in the sharer's language.
  const absolute = (u: string) => {
    const path = u.startsWith('/') && !/^\/(bn|en)\//.test(u) ? `/${locale}${u}` : u;
    return typeof window === 'undefined' ? path : new URL(path, window.location.origin).href;
  };
  const copy = async (u: string) => {
    try {
      await navigator.clipboard.writeText(absolute(u));
      toast({ tone: 'success', title: t('viz.linkCopied') });
    } catch {
      toast({ tone: 'info', title: t('vizDesigns.copyManually') });
    }
  };
  const share = useMutation({
    mutationFn: () => designService.share(designId),
    onSuccess: (r) => {
      onChange(r.shareUrl);
      trackViz('SHARE', productIds);
      if (r.shareUrl) void copy(r.shareUrl);
    },
  });
  const revoke = useMutation({
    mutationFn: () => designService.unshare(designId),
    onSuccess: () => {
      onChange(null);
      toast({ tone: 'success', title: t('vizDesigns.revoked') });
    },
  });
  const error = share.error ?? revoke.error;
  return (
    <div className="space-y-2" data-testid="design-share">
      {shareUrl ? (
        <>
          <Label htmlFor={`share-${designId}`}>{t('vizDesigns.shareLink')}</Label>
          <div className="flex gap-2">
            <Input
              id={`share-${designId}`}
              readOnly
              value={absolute(shareUrl)}
              onFocus={(e) => e.currentTarget.select()}
              data-testid="share-url"
            />
            <Button variant="secondary" onClick={() => void copy(shareUrl)} aria-label={t('vizDesigns.copy')}>
              <Copy />
            </Button>
          </div>
          <Button variant="ghost" size="sm" loading={revoke.isPending} onClick={() => revoke.mutate()}>
            <Link2Off />
            {t('vizDesigns.revoke')}
          </Button>
        </>
      ) : (
        <Button variant="ghost" loading={share.isPending} onClick={() => share.mutate()}>
          <Link2 />
          {t('vizDesigns.share')}
        </Button>
      )}
      <p className="text-xs text-text-muted">{t('vizDesigns.shareNote')}</p>
      {error && <Alert tone="error">{errorText(error, t('states.error'), f.tx)}</Alert>}
    </div>
  );
}

/** Quotation for every product with its boxes, or all of them into the cart. */
export function ConvertActions({ totals, title }: { totals: ProductTotal[]; title?: string }) {
  const t = useTranslations();
  const toast = useToast();
  const qc = useQueryClient();
  const pathname = usePathname();
  const { signedIn } = useSession();
  const withBoxes = totals.filter((x) => x.boxes > 0);
  const cart = useMutation({
    mutationFn: () => addTotalsToCart(withBoxes),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['cart'] });
      trackViz(
        'CART',
        withBoxes.map((x) => x.productId).filter((id) => !r.failed.includes(id)),
      );
      if (r.failed.length === 0) toast({ tone: 'success', title: t('vizDesigns.cartAdded', { n: r.added }) });
      else if (r.added > 0)
        toast({ tone: 'info', title: t('vizDesigns.cartPartial', { n: r.added, failed: r.failed.length }) });
      else toast({ tone: 'error', title: t('vizDesigns.cartNone') });
    },
  });
  if (withBoxes.length === 0) return null;
  return (
    <div className="grid gap-2" data-testid="design-convert">
      <Button asChild>
        <Link
          href={rfqHref(withBoxes, title)}
          data-testid="design-rfq"
          onClick={() =>
            trackViz(
              'RFQ',
              withBoxes.map((x) => x.productId),
            )
          }
        >
          <FileText />
          {withBoxes.length > 1
            ? t('vizDesigns.quoteAll', { n: withBoxes.length })
            : t('product.requestQuote')}
        </Link>
      </Button>
      {signedIn ? (
        <Button
          variant="secondary"
          loading={cart.isPending}
          onClick={() => cart.mutate()}
          data-testid="design-cart"
        >
          <ShoppingCart />
          {withBoxes.length > 1 ? t('vizDesigns.cartAll', { n: withBoxes.length }) : t('vizDesigns.cartOne')}
        </Button>
      ) : (
        <Button variant="secondary" asChild>
          <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
            <ShoppingCart />
            {t('vizDesigns.signInToBuy')}
          </Link>
        </Button>
      )}
      {cart.data && cart.data.added > 0 && (
        <Link href="/cart" className="text-sm font-semibold text-primary underline-offset-2 hover:underline">
          {t('vizDesigns.viewCart')}
        </Link>
      )}
    </div>
  );
}
