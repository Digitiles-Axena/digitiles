'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { partnerService } from '@/services/partner';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';

export default function PartnerQuotations() {
  const t = useTranslations();
  const f = useFormat();
  const q = useQuery({ queryKey: ['partner-quotations'], queryFn: partnerService.quotations });
  return (
    <div>
      <PageHeader title={t('ws.quotations')} subtitle={t('partner.quotationsSub')} />
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('quote.none')} />}>
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('ws.quotations')}
            columns={[
              {
                key: 'rfq',
                header: t('rfq.code'),
                cell: (r) => (
                  <Link className="font-semibold text-primary" href={`/partner/inquiries/${r.rfqId}`}>
                    #{r.rfqCode}
                  </Link>
                ),
              },
              { key: 'v', header: t('partner.versionCol'), cell: (r) => f.num(r.version) },
              { key: 'total', header: t('order.total'), cell: (r) => f.money(r.totals.total) },
              {
                key: 'valid',
                header: t('quote.validUntil'),
                cell: (r) => f.date(r.validUntil),
                mobileHidden: true,
              },
              { key: 's', header: t('common.status'), cell: (r) => <StatusChip status={r.status} /> },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
