'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrderStatus } from '@/contracts';
import { partnerService } from '@/services/partner';
import { ApiError } from '@/services/http';
import { ORDER_FLOW, orderMachine } from '@/domain/machines';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, KeyValue, StatusTimeline } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';
import { districtName } from '@/lib/geo';

export default function PartnerOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['partner-order', id], queryFn: () => partnerService.order(id) });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['partner-order', id] });
    void qc.invalidateQueries({ queryKey: ['partner-orders'] });
  };
  const status = useMutation({
    mutationFn: (to: OrderStatus) => partnerService.setStatus(id, to),
    onSuccess: refresh,
  });
  const [charge, setCharge] = React.useState('');
  const delivery = useMutation({
    mutationFn: () => partnerService.confirmDeliveryCharge(id, Number(charge)),
    onSuccess: refresh,
  });
  const [assign, setAssign] = React.useState({
    assigneeType: 'own_vehicle',
    transporterId: '',
    vehicle: '',
    eta: '',
  });
  const assignM = useMutation({ mutationFn: () => partnerService.assign(id, assign), onSuccess: refresh });
  const err = status.error ?? delivery.error ?? assignM.error;
  return (
    <Query q={q}>
      {({ order: o, snapshot, transporters }) => {
        const next = orderMachine
          .next(o.status, 'partner')
          .filter((s) => s !== 'cancelled' || o.status === 'placed');
        return (
          <div className="space-y-6">
            <PageHeader
              title={t('order.detailTitle', { code: o.code })}
              subtitle={`${o.customerName} • ${f.dateTime(o.createdAt)}`}
              crumbs={[{ label: t('ws.orders'), href: '/partner/orders' }, { label: `#${o.code}` }]}
              actions={<StatusChip status={o.status} />}
            />
            {err && (
              <Alert tone="error">{err instanceof ApiError ? f.tx(err.text) : t('states.error')}</Alert>
            )}
            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="space-y-4">
                <section className="card p-5">
                  <StatusTimeline steps={ORDER_FLOW} current={o.status} events={o.timeline} />
                </section>
                <section className="card p-5">
                  <h2 className="mb-2 text-md font-bold">{t('order.items')}</h2>
                  <ul className="space-y-1 text-base">
                    {o.items.map((i) => (
                      <li key={i.variantId} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {f.tx(i.name)}{' '}
                          <span className="text-sm text-text-muted">
                            ({t('order.lotLine', { lot: i.lotNo, shade: i.shadeCode, caliber: i.caliber })})
                          </span>
                        </span>
                        <span>
                          {f.num(i.boxes)} × {f.money(i.unitPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="card p-5 text-sm">
                  <h2 className="mb-1 text-md font-bold">{t('order.address')}</h2>
                  <p>
                    {o.address.recipient} • {o.address.phone}
                  </p>
                  <p>
                    {o.address.line}, {o.address.area}, {districtName(o.address.district, f.locale)}
                  </p>
                </section>
                {snapshot && (
                  <p className="text-xs text-text-muted">
                    {t('order.snapshot')}: <span className="font-mono">{snapshot.hash}</span>
                  </p>
                )}
              </div>
              <aside className="space-y-4">
                <div className="card p-5">
                  <KeyValue
                    rows={[
                      [t('quote.subtotal'), f.money(o.totals.subtotal)],
                      [t('quote.vat', { rate: f.num(o.totals.vatRateBps / 100) }), f.money(o.totals.vat)],
                      [
                        t('quote.delivery'),
                        o.deliveryConfirmed ? f.money(o.totals.delivery) : t('order.deliveryPending'),
                      ],
                      [
                        <strong key="k">{t('order.total')}</strong>,
                        <strong key="v">{f.money(o.totals.total)}</strong>,
                      ],
                    ]}
                  />
                </div>
                {next.length > 0 && (
                  <div className="card space-y-2 p-5">
                    <h2 className="text-md font-bold">{t('partner.advance')}</h2>
                    {next.map((s) => (
                      <Button
                        key={s}
                        block
                        variant={s === 'cancelled' ? 'danger' : 'primary'}
                        loading={status.isPending && status.variables === s}
                        onClick={() => status.mutate(s)}
                      >
                        {t('partner.moveTo', { status: t(`status.${s}` as 'status.placed') })}
                      </Button>
                    ))}
                  </div>
                )}
                {!o.deliveryConfirmed && o.source === 'cart' && (
                  <form
                    className="card space-y-2 p-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (Number(charge) >= 0 && charge !== '') delivery.mutate();
                    }}
                  >
                    <h2 className="text-md font-bold">{t('partner.deliveryCharge')}</h2>
                    <Label htmlFor="dc">{t('partner.qb.delivery')}</Label>
                    <Input
                      id="dc"
                      type="number"
                      min={0}
                      value={charge}
                      onChange={(e) => setCharge(e.target.value)}
                    />
                    <Button type="submit" block loading={delivery.isPending}>
                      {t('partner.confirmCharge')}
                    </Button>
                  </form>
                )}
                {['confirmed', 'preparing'].includes(o.status) && (
                  <form
                    className="card space-y-2 p-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      assignM.mutate();
                    }}
                  >
                    <h2 className="text-md font-bold">{t('partner.assign')}</h2>
                    <Label htmlFor="as-type">{t('partner.assignType')}</Label>
                    <Select
                      id="as-type"
                      value={assign.assigneeType}
                      onChange={(e) => setAssign((a) => ({ ...a, assigneeType: e.target.value }))}
                    >
                      <option value="own_vehicle">{t('partner.ownVehicle')}</option>
                      <option value="transport_partner">{t('partner.transportPartner')}</option>
                    </Select>
                    {assign.assigneeType === 'transport_partner' && (
                      <>
                        <Label htmlFor="as-tp">{t('partner.transporter')}</Label>
                        <Select
                          id="as-tp"
                          value={assign.transporterId}
                          onChange={(e) => setAssign((a) => ({ ...a, transporterId: e.target.value }))}
                        >
                          <option value="">{t('form.choose')}</option>
                          {transporters.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                        </Select>
                      </>
                    )}
                    <Label htmlFor="as-v">{t('partner.vehicle')}</Label>
                    <Input
                      id="as-v"
                      value={assign.vehicle}
                      onChange={(e) => setAssign((a) => ({ ...a, vehicle: e.target.value }))}
                    />
                    <Label htmlFor="as-eta">{t('order.eta')}</Label>
                    <Input
                      id="as-eta"
                      type="date"
                      value={assign.eta}
                      onChange={(e) => setAssign((a) => ({ ...a, eta: e.target.value }))}
                    />
                    <Button
                      type="submit"
                      block
                      loading={assignM.isPending}
                      disabled={assign.assigneeType === 'transport_partner' && !assign.transporterId}
                    >
                      {t('partner.assignSave')}
                    </Button>
                  </form>
                )}
              </aside>
            </div>
          </div>
        );
      }}
    </Query>
  );
}
