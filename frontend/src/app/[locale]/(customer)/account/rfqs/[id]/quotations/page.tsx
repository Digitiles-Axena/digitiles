'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, History, Layers, Trophy } from 'lucide-react';
import type { Quotation } from '@/contracts';
import { rfqService, quotationService } from '@/services/commerce';
import { ApiError, newIdempotencyKey } from '@/services/http';
import { lowestTotalIndex } from '@/domain/totals';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip, VerifiedBadge } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/feedback';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { districtName } from '@/lib/geo';

export default function QuotationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['rfq-quotations', id], queryFn: () => rfqService.quotations(id) });
  const [confirm, setConfirm] = React.useState<Quotation | null>(null);
  const [history, setHistory] = React.useState<string | null>(null);
  const key = React.useRef(newIdempotencyKey());
  const accept = useMutation({
    mutationFn: (qid: string) => quotationService.accept(qid, key.current),
    onSuccess: () => {
      void qc.invalidateQueries();
    },
    onSettled: () => {
      key.current = newIdempotencyKey();
    },
  });
  const hist = useQuery({
    queryKey: ['quotation', history],
    queryFn: () => quotationService.get(history!),
    enabled: !!history,
  });
  return (
    <Query q={q}>
      {({ rfq, items }) => {
        const live = items.filter((x) => x.status !== 'superseded' && x.status !== 'draft');
        const best = lowestTotalIndex(live.map((x) => x.totals));
        const accepted = live.find((x) => x.status === 'accepted');
        return (
          <div>
            <PageHeader
              title={t('quote.compareTitle', { code: rfq.code })}
              subtitle={`${rfq.title} • ${f.num(rfq.quantity)} ${t(`units.${rfq.unit}`)} • ${rfq.area}, ${districtName(rfq.district, f.locale)}`}
              crumbs={[{ label: t('rfq.mineTitle'), href: '/account/rfqs' }, { label: `#${rfq.code}` }]}
              actions={<StatusChip status={rfq.status} />}
            />
            {accept.isSuccess && (
              <Alert
                tone="success"
                className="mb-4"
                title={t('quote.acceptedTitle')}
                action={
                  <Button asChild size="sm">
                    <Link href={`/account/orders/${accept.data.order.id}`}>{t('quote.viewOrder')}</Link>
                  </Button>
                }
              >
                {t('quote.acceptedBody', {
                  order: accept.data.order.code,
                  lot: accept.data.snapshot.lot.lotNo,
                  hash: accept.data.snapshot.hash.slice(0, 10),
                })}
              </Alert>
            )}
            {accept.isError && (
              <Alert
                tone="error"
                className="mb-4"
                title={
                  accept.error instanceof ApiError && accept.error.code === 'LOT_UNAVAILABLE'
                    ? t('quote.lotUnavailableTitle')
                    : t('states.error')
                }
              >
                {accept.error instanceof ApiError ? f.tx(accept.error.text) : null}
                {accept.error instanceof ApiError && accept.error.code === 'LOT_UNAVAILABLE' && (
                  <p className="mt-1">{t('quote.lotUnavailableBody')}</p>
                )}
              </Alert>
            )}
            {live.length === 0 ? (
              <EmptyState title={t('quote.none')} body={t('quote.noneBody')} />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="quotation-compare">
                {live.map((x, i) => (
                  <article
                    key={x.id}
                    className={`card flex flex-col p-5 ${i === best && !accepted ? 'border-success ring-1 ring-success' : ''}`}
                    aria-labelledby={`q-${x.id}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2 id={`q-${x.id}`} className="text-md font-bold">
                        {x.partnerName}
                      </h2>
                      <StatusChip status={x.status} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {x.partnerVerified && <VerifiedBadge small />}
                      <Badge tone="outline">{t('quote.version', { n: f.num(x.version) })}</Badge>
                      {i === best && !accepted && (
                        <Badge tone="verified">
                          <Trophy className="size-3" aria-hidden />
                          {t('quote.lowest')}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-3 text-xl font-bold text-primary">{f.money(x.totals.total)}</p>
                    <KeyValue
                      className="mt-2 text-sm"
                      rows={[
                        [t('quote.subtotal'), f.money(x.totals.subtotal)],
                        [t('quote.discount'), `− ${f.money(x.totals.discount)}`],
                        [t('quote.vat', { rate: f.num(x.totals.vatRateBps / 100) }), f.money(x.totals.vat)],
                        [t('quote.delivery'), f.money(x.totals.delivery)],
                        [
                          t('quote.leadTime'),
                          t('quote.days', { min: f.num(x.leadTimeDays.min), max: f.num(x.leadTimeDays.max) }),
                        ],
                        [t('quote.validUntil'), f.date(x.validUntil)],
                        [t('quote.warranty'), x.terms.warranty],
                        [t('quote.payment'), x.terms.payment],
                      ]}
                    />
                    <div className="mt-3 rounded-ctl bg-fill-subtle p-2 text-sm">
                      <p className="flex items-center gap-1 font-semibold">
                        <Layers className="size-3.5" aria-hidden />
                        {t('quote.lot')}
                      </p>
                      {x.lot ? (
                        <p>
                          {t('quote.lotLine', {
                            lot: x.lot.lotNo,
                            shade: x.lot.shadeCode,
                            caliber: x.lot.caliber,
                            n: f.num(x.lot.availableBoxes),
                          })}
                        </p>
                      ) : (
                        <p className="text-warning-fg">{t('quote.noLot')}</p>
                      )}
                    </div>
                    <ul className="mt-3 space-y-1 text-sm">
                      {x.lines.map((ln) => (
                        <li key={ln.variantId} className="flex justify-between gap-2">
                          <span>
                            {ln.description} × {f.num(ln.boxes)}
                          </span>
                          <span>{f.money(ln.unitPrice)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                      {x.status === 'sent' && !accepted && (
                        <Button
                          className="flex-1"
                          onClick={() => setConfirm(x)}
                          data-testid={`accept-${x.id}`}
                        >
                          {t('quote.accept')}
                        </Button>
                      )}
                      {x.version > 1 && (
                        <Button variant="ghost" size="sm" onClick={() => setHistory(x.id)}>
                          <History />
                          {t('quote.history')}
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
              <DialogContent
                title={t('quote.confirmTitle')}
                description={t('quote.confirmBody')}
                closeLabel={t('actions.close')}
              >
                {confirm && (
                  <div className="space-y-3">
                    <KeyValue
                      rows={[
                        [t('order.seller'), confirm.partnerName],
                        [t('quote.version', { n: '' }).trim(), f.num(confirm.version)],
                        [t('order.total'), <strong key="v">{f.money(confirm.totals.total)}</strong>],
                        [t('quote.lot'), confirm.lot?.lotNo ?? '—'],
                      ]}
                    />
                    <Alert tone="info">{t('quote.immutableNote')}</Alert>
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" onClick={() => setConfirm(null)}>
                        {t('actions.cancel')}
                      </Button>
                      <Button
                        loading={accept.isPending}
                        onClick={() => accept.mutate(confirm.id, { onSettled: () => setConfirm(null) })}
                        data-testid="confirm-accept"
                      >
                        <CheckCircle2 />
                        {t('quote.confirmAccept')}
                      </Button>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>
            <Dialog open={!!history} onOpenChange={(o) => !o && setHistory(null)}>
              <DialogContent title={t('quote.history')} closeLabel={t('actions.close')}>
                {hist.data && (
                  <ol className="space-y-2">
                    {[hist.data.quotation, ...hist.data.history].map((h) => (
                      <li
                        key={h.id}
                        className="flex items-center justify-between rounded-ctl border border-border p-3 text-sm"
                      >
                        <span>
                          {t('quote.version', { n: f.num(h.version) })} •{' '}
                          {h.sentAt ? f.dateTime(h.sentAt) : '—'}
                        </span>
                        <span className="flex items-center gap-2">
                          {f.money(h.totals.total)}
                          <StatusChip status={h.status} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </DialogContent>
            </Dialog>
          </div>
        );
      }}
    </Query>
  );
}
