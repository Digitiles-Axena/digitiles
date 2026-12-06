'use client';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { meService } from '@/services/auth';
import { useNotifications, qk } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useNotifications();
  const read = useMutation({
    mutationFn: meService.markAllRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  });
  return (
    <div>
      <PageHeader
        title={t('notifications.title')}
        actions={
          <Button variant="secondary" size="sm" loading={read.isPending} onClick={() => read.mutate()}>
            {t('notifications.markAll')}
          </Button>
        }
      />
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={Bell} title={t('notifications.empty')} />}
      >
        {(d) => (
          <ul className="space-y-2">
            {d.items.map((n) => {
              const body = (
                <>
                  <p className="font-semibold">{f.tx(n.title)}</p>
                  <p className="text-sm text-text-muted">{f.tx(n.body)}</p>
                  <p className="mt-1 text-xs text-text-muted">{f.dateTime(n.at)}</p>
                </>
              );
              return (
                <li key={n.id} className={cn('card p-4', !n.read && 'border-l-4 border-l-primary')}>
                  {n.href ? (
                    <Link href={n.href} className="block">
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                  {!n.read && <span className="sr-only">{t('notifications.unread')}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Query>
    </div>
  );
}
