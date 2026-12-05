'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Plus, FileUp } from 'lucide-react';
import { partnerService } from '@/services/partner';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, StatCard, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { districtName } from '@/lib/geo';

export default function PartnerHome() {
  const t = useTranslations();
  const f = useFormat();
  const me = useQuery({ queryKey: ['partner-me'], queryFn: partnerService.me });
  const stats = useQuery({ queryKey: ['partner-stats'], queryFn: partnerService.stats });
  const inbox = useQuery({
    queryKey: ['partner-inquiries', 'new'],
    queryFn: () => partnerService.inquiries('new'),
  });
  const s = stats.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title={me.data?.partner?.name ?? t('ws.overview')}
        subtitle={t('partner.dashSub')}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href="/partner/products/import">
                <FileUp />
                {t('partner.import')}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/partner/products/new">
                <Plus />
                {t('partner.addProduct')}
              </Link>
            </Button>
          </>
        }
      />
      {s && s.profileCompletion < 100 && (
        <Alert
          tone="warning"
          title={t('partner.completeProfile', { n: f.num(s.profileCompletion) })}
          action={
            <Button asChild size="sm" variant="secondary">
              <Link href="/partner/profile">{t('actions.edit')}</Link>
            </Button>
          }
        >
          {t('partner.completeProfileBody')}
        </Alert>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          value={s ? f.num(s.activeProducts) : '—'}
          label={t('partner.stats.products')}
          href="/partner/products"
        />
        <StatCard
          value={s ? f.num(s.newInquiries) : '—'}
          label={t('partner.stats.inquiries')}
          tone="success"
          href="/partner/inquiries"
        />
        <StatCard
          value={s ? f.num(s.pendingQuotations) : '—'}
          label={t('partner.stats.quotations')}
          tone="text"
          href="/partner/quotations"
        />
        <StatCard
          value={s ? f.num(s.activeOrders) : '—'}
          label={t('partner.stats.orders')}
          tone="text"
          href="/partner/orders"
        />
      </div>
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg">{t('partner.newInquiries')}</h2>
          <Link className="text-sm font-semibold text-primary" href="/partner/inquiries">
            {t('actions.viewAll')}
          </Link>
        </div>
        <Query
          q={inbox}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState title={t('partner.inboxEmpty')} />}
        >
          {(d) => (
            <DataTable
              rows={d.items.slice(0, 5)}
              rowKey={(r) => r.id}
              caption={t('partner.newInquiries')}
              columns={[
                {
                  key: 'code',
                  header: t('rfq.code'),
                  cell: (r) => (
                    <Link className="font-semibold text-primary" href={`/partner/inquiries/${r.id}`}>
                      #{r.code}
                    </Link>
                  ),
                },
                { key: 'title', header: t('rfq.titleCol'), cell: (r) => r.title },
                {
                  key: 'qty',
                  header: t('rfq.quantity'),
                  cell: (r) => `${f.num(r.quantity)} ${t(`units.${r.unit}`)}`,
                },
                {
                  key: 'loc',
                  header: t('rfq.location'),
                  cell: (r) => districtName(r.district, f.locale),
                  mobileHidden: true,
                },
                { key: 'need', header: t('rfq.neededBy'), cell: (r) => f.date(r.neededBy) },
                { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.inbox} /> },
              ]}
            />
          )}
        </Query>
      </section>
    </div>
  );
}
