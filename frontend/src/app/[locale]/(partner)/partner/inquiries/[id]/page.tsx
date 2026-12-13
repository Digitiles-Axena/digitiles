'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { quotationBuilderSchema, type QuotationBuilderForm } from '@/contracts/forms';
import { partnerService } from '@/services/partner';
import { ApiError } from '@/services/http';
import { computeTotals } from '@/domain/totals';
import { selectLot } from '@/domain/lots';
import { calculate, parseTileSize, defaultWastage } from '@/domain/calculator';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { districtName } from '@/lib/geo';

export default function InquiryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['partner-inquiry', id], queryFn: () => partnerService.inquiry(id) });
  const form = useForm<QuotationBuilderForm>({
    resolver: zodResolver(quotationBuilderSchema),
    defaultValues: {
      variantId: '',
      boxes: 1,
      unitPrice: 0,
      deliveryCharge: 0,
      discount: 0,
      leadMin: 2,
      leadMax: 4,
      validityDays: 7,
      warranty: 'Manufacturer warranty against defects',
      payment: 'Cash on delivery',
    },
  });
  const v = useWatch({ control: form.control });
  const send = useMutation({
    mutationFn: (x: QuotationBuilderForm) => partnerService.sendQuotation(id, x),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['partner-inquiry', id] });
      void qc.invalidateQueries({ queryKey: ['partner-inquiries'] });
    },
  });
  const products = q.data?.ownProducts ?? [];
  const variants = products.flatMap((p) => p.variants.map((x) => ({ p, v: x })));
  React.useEffect(() => {
    const d = q.data;
    if (!d || form.getValues('variantId')) return;
    const pick = (d.product && variants.find((x) => x.p.id === d.product!.id)) ?? variants[0];
    if (!pick) return;
    let boxes = d.rfq.quantity;
    const size = parseTileSize(pick.v.size);
    if (d.rfq.unit === 'sqft' && size)
      boxes = calculate({
        unit: 'ft',
        length: d.rfq.quantity,
        width: 1,
        deductions: 0,
        tileWidthMm: size.w,
        tileLengthMm: size.l,
        piecesPerBox: pick.v.piecesPerBox,
        wastagePct: defaultWastage('straight'),
      }).boxes;
    form.reset({
      ...form.getValues(),
      variantId: pick.v.id,
      boxes: Math.ceil(boxes),
      unitPrice: pick.v.pricePerBox / 100,
    });
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = variants.find((x) => x.v.id === v.variantId);
  const totals = sel
    ? computeTotals({
        lines: [{ boxes: Number(v.boxes) || 0, unitPrice: Math.round((Number(v.unitPrice) || 0) * 100) }],
        discount: Math.round((Number(v.discount) || 0) * 100),
        deliveryCharge: Math.round((Number(v.deliveryCharge) || 0) * 100),
        vatRateBps: sel.v.vatRateBps,
      })
    : null;
  const lot = sel ? selectLot(sel.v.lots, Number(v.boxes) || 0) : null;
  const e = form.formState.errors;
  return (
    <Query q={q}>
      {(d) => (
        <div className="space-y-6">
          <PageHeader
            title={t('partner.inquiryTitle', { code: d.rfq.code })}
            subtitle={d.rfq.title}
            crumbs={[{ label: t('ws.inquiries'), href: '/partner/inquiries' }, { label: `#${d.rfq.code}` }]}
            actions={<StatusChip status={d.inbox} />}
          />
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-4">
              <div className="card p-5">
                <KeyValue
                  rows={[
                    [t('rfq.quantity'), `${f.num(d.rfq.quantity)} ${t(`units.${d.rfq.unit}`)}`],
                    ...(d.rfq.items.length
                      ? ([
                          [
                            t('rfq.itemsTitle'),
                            d.rfq.items
                              .map((it) => `${f.tx(it.name)} × ${f.num(it.boxes)} ${t('units.box')}`)
                              .join('; '),
                          ],
                        ] as [string, string][])
                      : []),
                    [t('rfq.location'), `${d.rfq.area}, ${districtName(d.rfq.district, f.locale)}`],
                    [t('rfq.neededBy'), f.date(d.rfq.neededBy)],
                    [t('rfq.notes'), d.rfq.notes || '—'],
                    [t('partner.customer'), t('partner.customerHidden')],
                  ]}
                />
              </div>
              {d.myQuotations.length > 0 && (
                <div className="card p-5">
                  <h2 className="mb-2 text-md font-bold">{t('partner.myQuotes')}</h2>
                  <ul className="space-y-1 text-sm">
                    {d.myQuotations.map((x) => (
                      <li key={x.id} className="flex justify-between">
                        <span>
                          {t('quote.version', { n: f.num(x.version) })} •{' '}
                          {x.sentAt ? f.dateTime(x.sentAt) : '—'}
                        </span>
                        <span className="flex items-center gap-2">
                          {f.money(x.totals.total)}
                          <StatusChip status={x.status} />
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm text-text-muted">{t('partner.reviseNote')}</p>
                </div>
              )}
              <form
                noValidate
                className="card grid gap-4 p-5 sm:grid-cols-2"
                onSubmit={form.handleSubmit((x) => send.mutate(x))}
                data-testid="quote-builder"
              >
                <h2 className="text-lg sm:col-span-2">
                  {d.myQuotations.length ? t('partner.revise') : t('partner.buildQuote')}
                </h2>
                <Field
                  id="qb-v"
                  label={t('partner.product')}
                  error={e.variantId?.message}
                  required
                  className="sm:col-span-2"
                >
                  <Select {...form.register('variantId')}>
                    <option value="">{t('form.choose')}</option>
                    {variants.map(({ p, v: x }) => (
                      <option key={x.id} value={x.id}>
                        {f.tx(p.name)} — {x.size} ({x.sku})
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field id="qb-boxes" label={t('partner.qb.boxes')} error={e.boxes?.message} required>
                  <Input type="number" inputMode="numeric" {...form.register('boxes')} />
                </Field>
                <Field id="qb-price" label={t('partner.qb.unitPrice')} error={e.unitPrice?.message} required>
                  <Input type="number" inputMode="decimal" step="any" {...form.register('unitPrice')} />
                </Field>
                <Field id="qb-del" label={t('partner.qb.delivery')} error={e.deliveryCharge?.message}>
                  <Input type="number" inputMode="decimal" {...form.register('deliveryCharge')} />
                </Field>
                <Field id="qb-disc" label={t('partner.qb.discount')} error={e.discount?.message}>
                  <Input type="number" inputMode="decimal" {...form.register('discount')} />
                </Field>
                <Field id="qb-lmin" label={t('partner.qb.leadMin')} error={e.leadMin?.message}>
                  <Input type="number" inputMode="numeric" {...form.register('leadMin')} />
                </Field>
                <Field id="qb-lmax" label={t('partner.qb.leadMax')} error={e.leadMax?.message}>
                  <Input type="number" inputMode="numeric" {...form.register('leadMax')} />
                </Field>
                <Field id="qb-valid" label={t('partner.qb.validity')} error={e.validityDays?.message}>
                  <Input type="number" inputMode="numeric" {...form.register('validityDays')} />
                </Field>
                <Field id="qb-pay" label={t('quote.payment')} error={e.payment?.message} required>
                  <Input {...form.register('payment')} />
                </Field>
                <Field
                  id="qb-war"
                  label={t('quote.warranty')}
                  error={e.warranty?.message}
                  required
                  className="sm:col-span-2"
                >
                  <Input {...form.register('warranty')} />
                </Field>
                {send.isError && (
                  <Alert tone="error" className="sm:col-span-2">
                    {send.error instanceof ApiError ? f.tx(send.error.text) : t('states.error')}
                  </Alert>
                )}
                {send.isSuccess && (
                  <Alert tone="success" className="sm:col-span-2">
                    {t('partner.quoteSent', { v: f.num(send.data.version) })}
                  </Alert>
                )}
                <Button
                  type="submit"
                  size="lg"
                  loading={send.isPending}
                  disabled={!!lot && !lot.ok}
                  className="sm:col-span-2"
                  data-testid="send-quote"
                >
                  <Send />
                  {t('partner.sendQuote')}
                </Button>
              </form>
            </div>
            <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-24" aria-live="polite">
              <h2 className="text-md font-bold">{t('partner.preview')}</h2>
              {totals && (
                <KeyValue
                  rows={[
                    [t('quote.subtotal'), f.money(totals.subtotal)],
                    [t('quote.discount'), `− ${f.money(totals.discount)}`],
                    [t('quote.vat', { rate: f.num(totals.vatRateBps / 100) }), f.money(totals.vat)],
                    [t('quote.delivery'), f.money(totals.delivery)],
                    [
                      <strong key="k">{t('order.total')}</strong>,
                      <strong key="v">{f.money(totals.total)}</strong>,
                    ],
                  ]}
                />
              )}
              {lot &&
                (lot.ok ? (
                  <Alert tone="success">
                    {t('product.lotOk', {
                      lot: lot.lot.lotNo,
                      shade: lot.lot.shadeCode,
                      n: f.num(lot.available),
                    })}
                  </Alert>
                ) : (
                  <Alert tone="warning" title={t('partner.noLotTitle')}>
                    {t('product.lotNone', { n: f.num(lot.largestAvailable) })}
                  </Alert>
                ))}
              <p className="text-xs text-text-muted">{t('partner.vatNote')}</p>
            </aside>
          </div>
        </div>
      )}
    </Query>
  );
}
