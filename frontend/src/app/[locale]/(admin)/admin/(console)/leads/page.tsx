'use client';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Select } from '@/components/ui/input';
import { districtName } from '@/lib/geo';

export default function Leads() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-leads'], queryFn: adminService.leads });
  const m = useMutation({
    mutationFn: (v: { id: string; status: string }) => adminService.setLead(v.id, v.status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-leads'] }),
  });
  return (
    <div>
      <PageHeader title={t('ws.leads')} subtitle={t('admin.leadsSub')} />
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('states.empty')} />}>
        {(d) => (
          <DataTable
            rows={d.items}
            rowKey={(r) => r.id}
            caption={t('ws.leads')}
            columns={[
              { key: 'n', header: t('form.name'), cell: (r) => r.name },
              { key: 'p', header: t('form.mobile'), cell: (r) => r.phone },
              {
                key: 'd',
                header: t('form.district'),
                cell: (r) => districtName(r.district, f.locale),
                mobileHidden: true,
              },
              {
                key: 'tm',
                header: t('callback.time'),
                cell: (r) => t(`slot.${r.preferredTime}` as 'slot.morning'),
                mobileHidden: true,
              },
              { key: 'at', header: t('admin.submitted'), cell: (r) => f.dateTime(r.createdAt) },
              {
                key: 's',
                header: t('common.status'),
                cell: (r) => (
                  <Select
                    aria-label={t('common.status')}
                    className="w-auto"
                    value={r.status}
                    onChange={(e) => m.mutate({ id: r.id, status: e.target.value })}
                  >
                    {['new', 'contacted', 'closed'].map((s) => (
                      <option key={s} value={s}>
                        {t(`status.${s}` as 'status.new')}
                      </option>
                    ))}
                  </Select>
                ),
              },
            ]}
          />
        )}
      </Query>
    </div>
  );
}
