'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, Truck } from 'lucide-react';
import { orderService } from '@/services/commerce';
import { ApiError } from '@/services/http';
import { ORDER_FLOW, orderMachine } from '@/domain/machines';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, KeyValue, StatusTimeline } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Select, Textarea, Label, Input } from '@/components/ui/input';
import { districtName } from '@/lib/geo';

export default function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['order', id], queryFn: () => orderService.get(id) });
  const [dialog, setDialog] = React.useState<'cancel' | 'issue' | null>(null);
  const [reason, setReason] = React.useState('');
  const [kind, setKind] = React.useState('shade_mismatch');
  const [photos, setPhotos] = React.useState(0);
  const done = () => {
    setDialog(null);
    setReason('');
    void qc.invalidateQueries({ queryKey: ['order', id] });
  };
  const cancel = useMutation({ mutationFn: () => orderService.cancel(id, reason), onSuccess: done });
  const issue = useMutation({
    mutationFn: () => orderService.issue(id, { kind, description: reason, photos }),
    onSuccess: done,
  });
  const err = cancel.error ?? issue.error;
  return (
    <Query q={q}>
      {({ order: o, snapshot }) => {
        const canCancel = orderMachine.can(o.status, 'cancelled', 'customer');
        const canIssue = orderMachine.can(o.status, 'issue_open', 'customer');
        return (
          <div className="space-y-6">
            <PageHeader
              title={t('order.detailTitle', { code: o.code })}
              subtitle={`${o.partnerName} • ${f.dateTime(o.createdAt)}`}
              crumbs={[{ label: t('order.mineTitle'), href: '/account/orders' }, { label: `#${o.code}` }]}
              actions={<StatusChip status={o.status} />}
            />
            {err && (
              <Alert tone="error">{err instanceof ApiError ? f.tx(err.text) : t('states.error')}</Alert>
            )}
            <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
              <div className="space-y-6">
                <section className="card p-5">
                  <h2 className="mb-4 flex items-center gap-2 text-lg">
                    <Truck className="size-5 text-primary" aria-hidden />
                    {t('order.tracking')}
                  </h2>
                  <StatusTimeline steps={ORDER_FLOW} current={o.status} events={o.timeline} />
                  {o.delivery.assignee && (
                    <p className="mt-4 text-sm">
                      {t('order.assignee', { name: o.delivery.assignee, vehicle: o.delivery.vehicle ?? '—' })}
                      {o.delivery.eta && ` • ${t('order.eta')}: ${f.date(o.delivery.eta)}`}
                    </p>
                  )}
                </section>
                <section className="card overflow-hidden">
                  <h2 className="p-5 pb-0 text-lg">{t('order.items')}</h2>
                  <ul className="divide-y divide-border">
                    {o.items.map((i) => (
                      <li key={i.variantId} className="flex flex-wrap justify-between gap-2 p-5 text-base">
                        <span>
                          <span className="font-semibold">{f.tx(i.name)}</span>
                          <span className="block text-sm text-text-muted">
                            {t('order.lotLine', { lot: i.lotNo, shade: i.shadeCode, caliber: i.caliber })}
                          </span>
                        </span>
                        <span>
                          {f.num(i.boxes)} × {f.money(i.unitPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
                {o.issue && (
                  <Alert
                    tone={o.issue.status === 'open' ? 'warning' : 'info'}
                    title={t('order.issueTitle', { kind: t(`issue.${o.issue.kind}`) })}
                  >
                    {o.issue.description}
                    {o.issue.resolution && <p className="mt-1">{o.issue.resolution}</p>}
                  </Alert>
                )}
              </div>
              <aside className="space-y-4">
                <div className="card p-5">
                  <h2 className="mb-2 text-md font-bold">{t('order.summary')}</h2>
                  <KeyValue
                    rows={[
                      [t('quote.subtotal'), f.money(o.totals.subtotal)],
                      [t('quote.discount'), `− ${f.money(o.totals.discount)}`],
                      [t('quote.vat', { rate: f.num(o.totals.vatRateBps / 100) }), f.money(o.totals.vat)],
                      [
                        t('quote.delivery'),
                        o.deliveryConfirmed ? f.money(o.totals.delivery) : t('order.deliveryPending'),
                      ],
                      [
                        <strong key="k">{t('order.total')}</strong>,
                        <strong key="v">{f.money(o.totals.total)}</strong>,
                      ],
                      [
                        t('order.payment'),
                        `${t(`payment.${o.payment.method}`)} • ${t(`payment.${o.payment.status}`)}`,
                      ],
                    ]}
                  />
                </div>
                <div className="card p-5 text-sm">
                  <h2 className="mb-1 text-md font-bold">{t('order.address')}</h2>
                  <p>
                    {o.address.recipient} • {o.address.phone}
                  </p>
                  <p>
                    {o.address.line}, {o.address.area}, {districtName(o.address.district, f.locale)}
                  </p>
                </div>
                {snapshot && (
                  <div className="card p-5 text-sm" data-testid="snapshot">
                    <h2 className="mb-1 flex items-center gap-2 text-md font-bold">
                      <Fingerprint className="size-4 text-primary" aria-hidden />
                      {t('order.snapshot')}
                    </h2>
                    <p>{t('order.snapshotBody', { v: f.num(snapshot.quotationVersion) })}</p>
                    <p className="mt-1 break-all font-mono text-xs text-text-muted">{snapshot.hash}</p>
                  </div>
                )}
                <div className="grid gap-2">
                  {canCancel && (
                    <Button variant="secondary" onClick={() => setDialog('cancel')}>
                      {t('order.cancel')}
                    </Button>
                  )}
                  {canIssue && (
                    <Button variant="secondary" onClick={() => setDialog('issue')}>
                      {t('order.reportIssue')}
                    </Button>
                  )}
                </div>
              </aside>
            </div>
            <Dialog open={!!dialog} onOpenChange={(x) => !x && setDialog(null)}>
              <DialogContent
                title={dialog === 'cancel' ? t('order.cancelTitle') : t('order.reportIssue')}
                closeLabel={t('actions.close')}
              >
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (reason.trim().length < 5) return;
                    (dialog === 'cancel' ? cancel : issue).mutate();
                  }}
                >
                  {dialog === 'issue' && (
                    <div>
                      <Label htmlFor="i-kind">{t('order.issueKind')}</Label>
                      <Select id="i-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                        {['shade_mismatch', 'breakage', 'short_delivery', 'return', 'other'].map((k) => (
                          <option key={k} value={k}>
                            {t(`issue.${k}` as 'issue.other')}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                  <div>
                    <Label htmlFor="i-reason">{t('order.reason')}</Label>
                    <Textarea
                      id="i-reason"
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      aria-describedby="i-hint"
                    />
                    <p id="i-hint" className="text-sm text-text-muted">
                      {t('validation.reasonRequired')}
                    </p>
                  </div>
                  {dialog === 'issue' && (
                    <div>
                      <Label htmlFor="i-photos">{t('order.photos')}</Label>
                      <Input
                        id="i-photos"
                        type="number"
                        min={0}
                        max={5}
                        value={photos}
                        onChange={(e) => setPhotos(Number(e.target.value))}
                      />
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                      {t('actions.back')}
                    </Button>
                    <Button
                      type="submit"
                      variant={dialog === 'cancel' ? 'danger' : 'primary'}
                      disabled={reason.trim().length < 5}
                      loading={cancel.isPending || issue.isPending}
                    >
                      {dialog === 'cancel' ? t('order.confirmCancel') : t('actions.submit')}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        );
      }}
    </Query>
  );
}
