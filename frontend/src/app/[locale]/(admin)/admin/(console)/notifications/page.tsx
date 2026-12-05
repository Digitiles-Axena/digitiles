'use client';
import { useTranslations } from 'next-intl';
import { useNotifications } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';

export default function AdminNotifications() {
  const t = useTranslations();
  const f = useFormat();
  const q = useNotifications();
  return (
    <div className="max-w-3xl">
      <PageHeader title={t('notifications.title')} />
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={t('notifications.empty')} />}
      >
        {(d) => (
          <ul className="space-y-2">
            {d.items.map((n) => (
              <li key={n.id} className="card p-4">
                {n.href ? (
                  <Link href={n.href} className="font-semibold text-primary">
                    {f.tx(n.title)}
                  </Link>
                ) : (
                  <p className="font-semibold">{f.tx(n.title)}</p>
                )}
                <p className="text-sm text-text-muted">{f.tx(n.body)}</p>
                <p className="text-xs text-text-muted">{f.dateTime(n.at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Query>
    </div>
  );
}
