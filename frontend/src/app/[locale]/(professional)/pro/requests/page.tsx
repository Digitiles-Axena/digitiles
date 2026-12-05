'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BookingStatus } from '@/contracts';
import { proService } from '@/services/professional';
import { ApiError } from '@/services/http';
import { bookingMachine } from '@/domain/machines';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { districtName } from '@/lib/geo';

export default function ProRequests() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const [tab, setTab] = React.useState('all');
  const [quote, setQuote] = React.useState<Record<string, string>>({});
  const q = useQuery({
    queryKey: ['pro-requests', tab],
    queryFn: () => proService.requests(tab === 'all' ? undefined : tab),
  });
  const m = useMutation({
    mutationFn: (v: { id: string; to: BookingStatus; quote?: number }) =>
      proService.setBookingStatus(v.id, v.to, {
        quote: v.quote,
        reason: v.to === 'declined' ? 'Not available on this date' : undefined,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pro-requests'] }),
  });
  return (
    <div>
      <PageHeader title={t('ws.requests')} subtitle={t('pro.requestsSub')} />
      {m.isError && (
        <Alert tone="error" className="mb-3">
          {m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}
        </Alert>
      )}
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList className="overflow-x-auto">
          {['all', 'requested', 'accepted', 'scheduled', 'in_progress', 'completed'].map((s) => (
            <TabsTrigger key={s} value={s}>
              {s === 'all' ? t('market.all') : t(`status.${s}` as 'status.requested')}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('pro.noRequests')} />}>
        {(d) => (
          <ul className="space-y-3">
            {d.items.map((b) => {
              const next = bookingMachine.next(b.status, 'professional');
              return (
                <li key={b.id} className="card space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      #{b.code} — {f.tx(b.serviceTitle)}
                    </p>
                    <StatusChip status={b.status} />
                  </div>
                  <p className="text-sm text-text-muted">
                    {b.customerName} • {f.date(b.date)} • {t(`slot.${b.slot}`)} • {b.area},{' '}
                    {districtName(b.district, f.locale)}
                  </p>
                  {b.notes && <p className="text-base">{b.notes}</p>}
                  {b.quote !== null && (
                    <p className="text-sm">{t('booking.quote', { amount: f.money(b.quote) })}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {b.status === 'requested' && (
                      <Input
                        aria-label={t('pro.quoteAmount')}
                        placeholder={t('pro.quoteAmount')}
                        type="number"
                        min={0}
                        className="w-36"
                        value={quote[b.id] ?? ''}
                        onChange={(e) => setQuote((x) => ({ ...x, [b.id]: e.target.value }))}
                      />
                    )}
                    {next.map((to) => (
                      <Button
                        key={to}
                        size="sm"
                        variant={to === 'declined' ? 'secondary' : 'primary'}
                        loading={m.isPending && m.variables?.id === b.id && m.variables.to === to}
                        onClick={() =>
                          m.mutate({
                            id: b.id,
                            to,
                            quote: to === 'accepted' && quote[b.id] ? Number(quote[b.id]) : undefined,
                          })
                        }
                      >
                        {t(`pro.actions.${to}` as 'pro.actions.accepted')}
                      </Button>
                    ))}
                    {b.projectId && (
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/pro/projects/${b.projectId}`}>{t('booking.project')}</Link>
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Query>
    </div>
  );
}
