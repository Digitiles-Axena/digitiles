'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { checkoutSchema, type CheckoutForm, type AddressForm } from '@/contracts/forms';
import { cartService } from '@/services/commerce';
import { ApiError, newIdempotencyKey } from '@/services/http';
import { useCart } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, Stepper, KeyValue } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { AddressFields } from '@/components/customer/address-fields';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Textarea, Label } from '@/components/ui/input';
import { districtName } from '@/lib/geo';
import { plain } from '@/lib/utils';
import type { UseFormReturn } from 'react-hook-form';

export default function CheckoutPage() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const cart = useCart();
  const [step, setStep] = React.useState(0);
  const key = React.useRef(newIdempotencyKey());
  const form = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      label: 'Home',
      recipient: '',
      phone: '',
      district: '',
      area: '',
      line: '',
      paymentMethod: 'cod',
      notes: '',
    },
  });
  const m = useMutation({
    mutationFn: (v: CheckoutForm) => cartService.checkout({ ...v, notes: plain(v.notes ?? '') }, key.current),
    onSuccess: () => {
      setStep(2);
      void qc.invalidateQueries();
    },
  });
  const v = form.getValues();
  return (
    <div className="container max-w-4xl pb-20 pt-6">
      <PageHeader
        title={t('checkout.title')}
        crumbs={[{ label: t('cart.title'), href: '/cart' }, { label: t('checkout.title') }]}
      />
      <Stepper
        steps={[t('checkout.steps.delivery'), t('checkout.steps.review'), t('checkout.steps.done')]}
        current={step}
      />
      <div className="mt-6">
        {step === 2 && m.data ? (
          <div className="card p-8 text-center" data-testid="checkout-done">
            <CheckCircle2 className="mx-auto size-12 text-success-fg" aria-hidden />
            <h2 className="mt-3 text-xl">{t('checkout.doneTitle')}</h2>
            <p className="mt-1 text-text-muted">
              {t('checkout.doneBody', { n: f.num(m.data.orders.length) })}
            </p>
            <ul className="mx-auto mt-4 max-w-sm space-y-1">
              {m.data.orders.map((o) => (
                <li key={o.id}>
                  <Link className="font-semibold text-primary" href={`/account/orders/${o.id}`}>
                    #{o.code}
                  </Link>{' '}
                  — {o.partnerName} — {f.money(o.totals.total)}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <Query
            q={cart}
            isEmpty={(d) => d.count === 0}
            empty={
              <EmptyState
                title={t('cart.empty')}
                action={
                  <Button asChild>
                    <Link href="/marketplace">{t('nav.marketplace')}</Link>
                  </Button>
                }
              />
            }
          >
            {(d) =>
              step === 0 ? (
                <form
                  noValidate
                  className="card grid gap-4 p-5 sm:grid-cols-2"
                  onSubmit={form.handleSubmit(() => setStep(1))}
                >
                  <AddressFields form={form as unknown as UseFormReturn<AddressForm>} prefix="co" />
                  <fieldset className="sm:col-span-2">
                    <legend className="mb-2 text-sm font-semibold">{t('checkout.payment')}</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(['cod', 'bank_transfer'] as const).map((p) => (
                        <label key={p} className="card flex cursor-pointer items-center gap-2 p-3">
                          <input
                            type="radio"
                            value={p}
                            className="accent-[rgb(var(--primary))]"
                            {...form.register('paymentMethod')}
                          />
                          {t(`payment.${p}`)}
                        </label>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-text-muted">{t('checkout.noOnlinePayment')}</p>
                  </fieldset>
                  <div className="sm:col-span-2">
                    <Label htmlFor="co-notes">{t('checkout.notes')}</Label>
                    <Textarea id="co-notes" rows={3} {...form.register('notes')} />
                  </div>
                  <Button type="submit" size="lg" className="sm:col-span-2">
                    {t('checkout.review')}
                  </Button>
                </form>
              ) : (
                <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
                  <div className="space-y-4">
                    {d.groups.map((g) => (
                      <section key={g.partnerId} className="card p-4">
                        <h2 className="mb-2 font-bold">{t('cart.seller', { name: g.partnerName })}</h2>
                        <ul className="space-y-1 text-sm">
                          {g.lines.map((l) => (
                            <li key={l.variantId} className="flex justify-between">
                              <span>
                                {f.tx(l.name)} × {f.num(l.boxes)}
                              </span>
                              <span>{f.money(l.lineTotal)}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-right font-semibold">{f.money(g.totals.total)}</p>
                      </section>
                    ))}
                    <div className="card p-4 text-sm">
                      <h2 className="mb-1 font-bold">{t('order.address')}</h2>
                      <p>
                        {v.recipient} • {v.phone}
                      </p>
                      <p>
                        {v.line}, {v.area}, {districtName(v.district, f.locale)}
                      </p>
                      <p className="mt-1">
                        {t('checkout.payment')}: {t(`payment.${v.paymentMethod}`)}
                      </p>
                    </div>
                  </div>
                  <aside className="card h-fit space-y-3 p-5">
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
                    <Alert tone="info">{t('checkout.splitNote', { n: f.num(d.groups.length) })}</Alert>
                    {m.isError && (
                      <Alert tone="error">
                        {m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}
                      </Alert>
                    )}
                    <div className="flex gap-2">
                      <Button variant="secondary" onClick={() => setStep(0)}>
                        {t('actions.back')}
                      </Button>
                      <Button
                        className="flex-1"
                        loading={m.isPending}
                        onClick={() => m.mutate(form.getValues())}
                        data-testid="place-order"
                      >
                        {t('checkout.place')}
                      </Button>
                    </div>
                  </aside>
                </div>
              )
            }
          </Query>
        )}
      </div>
    </div>
  );
}
