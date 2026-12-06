'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calculator, FileText, Search } from 'lucide-react';
import { meService } from '@/services/auth';
import { useMyOrders, useMyRfqs } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, StatCard, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';

export default function AccountHome() {
  const t = useTranslations();
  const f = useFormat();
  const { session } = useSession();
  const stats = useQuery({ queryKey: ['me-stats'], queryFn: meService.stats });
  const rfqs = useMyRfqs();
  const orders = useMyOrders();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('account.hello', { name: session?.user.name ?? '' })}
        subtitle={t('account.subtitle')}
        actions={
          <Button asChild>
            <Link href="/rfq/new">
              <FileText />
              {t('account.newRfq')}
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          value={stats.data ? f.num(stats.data.inquiries) : '—'}
          label={t('account.stats.inquiries')}
          href="/account/rfqs"
        />
        <StatCard
          value={stats.data ? f.num(stats.data.newQuotations) : '—'}
          label={t('account.stats.quotations')}
          tone="success"
          href="/account/rfqs"
        />
        <StatCard
          value={stats.data ? f.num(stats.data.activeOrders) : '—'}
          label={t('account.stats.orders')}
          tone="text"
          href="/account/orders"
        />
        <StatCard
          value={stats.data ? f.num(stats.data.saved) : '—'}
          label={t('account.stats.saved')}
          tone="text"
          href="/pinboard"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['/marketplace', Search, 'browse'],
          ['/calculator', Calculator, 'calc'],
          ['/rfq/new', FileText, 'rfq'],
        ].map(([h, I, k]) => {
          const Icon = I as typeof Search;
          return (
            <Link
              key={k as string}
              href={h as string}
              className="card flex items-center gap-3 p-4 hover:border-primary"
            >
              <Icon className="size-5 text-primary" aria-hidden />
              <span className="font-semibold">
                {t(`account.quick.${k as string}` as 'account.quick.browse')}
              </span>
              <ArrowRight className="ml-auto size-4" aria-hidden />
            </Link>
          );
        })}
      </div>
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg">{t('account.recentRfqs')}</h2>
          <Link href="/account/rfqs" className="text-sm font-semibold text-primary">
            {t('actions.viewAll')}
          </Link>
        </div>
        <Query
          q={rfqs}
          isEmpty={(d) => d.items.length === 0}
          empty={
            <EmptyState
              title={t('rfq.empty')}
              action={
                <Button asChild>
                  <Link href="/rfq/new">{t('account.newRfq')}</Link>
                </Button>
              }
            />
          }
        >
          {(d) => (
            <DataTable
              rows={d.items.slice(0, 4)}
              rowKey={(r) => r.id}
              caption={t('account.recentRfqs')}
              columns={[
                {
                  key: 'code',
                  header: t('rfq.code'),
                  cell: (r) => (
                    <Link className="font-semibold text-primary" href={`/account/rfqs/${r.id}/quotations`}>
                      #{r.code}
                    </Link>
                  ),
                },
                { key: 'title', header: t('rfq.titleCol'), cell: (r) => r.title },
                { key: 'q', header: t('rfq.quotations'), cell: (r) => f.num(r.quotationCount) },
                { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
              ]}
            />
          )}
        </Query>
      </section>
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg">{t('account.recentOrders')}</h2>
          <Link href="/account/orders" className="text-sm font-semibold text-primary">
            {t('actions.viewAll')}
          </Link>
        </div>
        <Query
          q={orders}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState title={t('order.empty')} />}
        >
          {(d) => (
            <DataTable
              rows={d.items.slice(0, 4)}
              rowKey={(r) => r.id}
              caption={t('account.recentOrders')}
              columns={[
                {
                  key: 'code',
                  header: t('order.code'),
                  cell: (r) => (
                    <Link className="font-semibold text-primary" href={`/account/orders/${r.id}`}>
                      #{r.code}
                    </Link>
                  ),
                },
                { key: 'seller', header: t('order.seller'), cell: (r) => r.partnerName },
                { key: 'total', header: t('order.total'), cell: (r) => f.money(r.totals.total) },
                { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
              ]}
            />
          )}
        </Query>
      </section>
    </div>
  );
}
