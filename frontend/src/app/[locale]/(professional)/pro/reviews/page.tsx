'use client';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { proService } from '@/services/professional';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, Stars } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';

export default function ProReviews() {
  const t = useTranslations();
  const f = useFormat();
  const q = useQuery({ queryKey: ['pro-reviews'], queryFn: proService.reviews });
  return (
    <div className="max-w-3xl">
      <PageHeader title={t('ws.reviews')} subtitle={t('pro.reviewsSub')} />
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={t('product.noReviews')} />}
      >
        {(d) => (
          <ul className="space-y-3">
            {d.items.map((r) => (
              <li key={r.id} className="card p-4">
                <div className="flex justify-between">
                  <p className="font-semibold">{r.author}</p>
                  <Stars value={r.rating} />
                </div>
                <p className="mt-1">{f.tx(r.body)}</p>
                <p className="text-xs text-text-muted">{f.date(r.at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Query>
    </div>
  );
}
