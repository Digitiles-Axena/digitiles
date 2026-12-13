'use client';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { cartService } from '@/services/commerce';
import { useCart, qk } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

export default function CartPage() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const cart = useCart();
  const set = (d: Awaited<ReturnType<typeof cartService.get>>) => qc.setQueryData(qk.cart, d);
  const update = useMutation({
    mutationFn: (v: { variantId: string; boxes: number }) => cartService.update(v.variantId, v.boxes),
    onSuccess: set,
  });
  const remove = useMutation({ mutationFn: cartService.remove, onSuccess: set });
  return (
    <div className="container pb-20 pt-6">
      <PageHeader title={t('cart.title')} subtitle={t('cart.subtitle')} />
      <Query
        q={cart}
        isEmpty={(d) => d.count === 0}
        empty={
          <EmptyState
            icon={ShoppingCart}
            title={t('cart.empty')}
            action={
              <Button asChild>
                <Link href="/marketplace">{t('nav.marketplace')}</Link>
              </Button>
            }
          />
        }
      >
        {(d) => (
          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              {d.groups.map((g) => (
                <section
                  key={g.partnerId}
                  className="card overflow-hidden"
                  aria-labelledby={`g-${g.partnerId}`}
                >
                  <h2
                    id={`g-${g.partnerId}`}
                    className="border-b border-border bg-fill-warm/60 px-4 py-3 text-md font-bold"
                  >
                    {t('cart.seller', { name: g.partnerName })}
                  </h2>
                  <ul className="divide-y divide-border">
                    {g.lines.map((l) => (
                      <li key={l.variantId} className="flex flex-wrap items-center gap-3 p-4">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{f.tx(l.name)}</p>
                          <p className="text-sm text-text-muted">
                            {f.digits(l.size)} • {f.money(l.unitPrice)}
                          </p>
                          {!l.available && <p className="text-sm text-warning-fg">{t('cart.noSingleLot')}</p>}
                        </div>
                        <div
                          className="flex items-center gap-1"
                          role="group"
                          aria-label={t('product.quantity')}
                        >
                          <Button
                            size="icon"
                            variant="secondary"
                            aria-label={t('cart.decrease')}
                            disabled={l.boxes <= 1 || update.isPending}
                            onClick={() => update.mutate({ variantId: l.variantId, boxes: l.boxes - 1 })}
                          >
                            <Minus />
                          </Button>
                          <span className="w-10 text-center font-semibold" aria-live="polite">
                            {f.num(l.boxes)}
                          </span>
                          <Button
                            size="icon"
                            variant="secondary"
                            aria-label={t('cart.increase')}
                            disabled={update.isPending}
                            onClick={() => update.mutate({ variantId: l.variantId, boxes: l.boxes + 1 })}
                          >
                            <Plus />
                          </Button>
                        </div>
                        <p className="w-28 text-right font-semibold">{f.money(l.lineTotal)}</p>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t('actions.remove')}
                          onClick={() => remove.mutate(l.variantId)}
                        >
                          <Trash2 />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-24">
              <KeyValue
                rows={[
                  [t('quote.subtotal'), f.money(d.totals.subtotal)],
                  [t('quote.vat', { rate: f.num(d.totals.vatRateBps / 100) }), f.money(d.totals.vat)],
                  [t('quote.delivery'), t('order.deliveryPending')],
                  [
                    <strong key="k">{t('order.total')}</strong>,
                    <strong key="v">{f.money(d.totals.total)}</strong>,
                  ],
                ]}
              />
              <Alert tone="info">{t('cart.splitNote', { n: f.num(d.groups.length) })}</Alert>
              <Button
                asChild
                block
                size="lg"
                disabled={d.groups.some((g) => g.lines.some((l) => !l.available))}
              >
                <Link href="/checkout">{t('cart.checkout')}</Link>
              </Button>
            </aside>
          </div>
        )}
      </Query>
    </div>
  );
}
