'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { ApiError } from '@/services/http';
import { productMachine } from '@/domain/machines';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { Button } from '@/components/ui/button';
import { Label, Textarea } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

export default function ModerationCase({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-mod', id], queryFn: () => adminService.moderationCase(id) });
  const [reason, setReason] = React.useState('');
  const m = useMutation({
    mutationFn: (d: string) => adminService.moderate(id, d, reason),
    onSuccess: () => {
      setReason('');
      void qc.invalidateQueries();
    },
  });
  return (
    <Query q={q}>
      {({ product: p, partner, brand, category, missing, history }) => {
        const v = p.variants[0];
        const actions = (
          ['in_review', 'published', 'needs_changes', 'rejected', 'suspended'] as const
        ).filter((s) => productMachine.can(p.status, s, 'admin'));
        return (
          <div className="space-y-6">
            <PageHeader
              title={f.tx(p.name)}
              subtitle={`${partner?.name ?? ''} • ${brand?.name ?? ''} • ${f.tx(category?.name)}`}
              crumbs={[{ label: t('ws.moderation'), href: '/admin/moderation' }, { label: f.tx(p.name) }]}
              actions={<StatusChip status={p.status} />}
            />
            {m.isError && (
              <Alert tone="error">
                {m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}
              </Alert>
            )}
            {m.isSuccess && <Alert tone="success">{t('admin.decisionSaved')}</Alert>}
            {missing.length > 0 && (
              <Alert tone="warning" title={t('partner.missingTitle')}>
                {missing.join(', ')}
              </Alert>
            )}
            {partner && partner.verification !== 'approved' && (
              <Alert tone="warning">{t('admin.partnerNotApproved')}</Alert>
            )}
            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="space-y-4">
                <div className="h-48 overflow-hidden rounded-card border border-border">
                  <TileSwatch swatch={p.swatch} seed={p.id} />
                </div>
                <section className="card p-5">
                  <KeyValue
                    rows={[
                      ['SKU', v.sku],
                      [t('product.spec.size'), v.size],
                      [t('product.spec.finish'), v.finish],
                      [t('compare.price'), f.money(v.pricePerBox)],
                      [t('product.spec.water'), p.specs.waterAbsorption ?? '—'],
                      [t('product.spec.pei'), p.specs.pei ?? '—'],
                      [t('product.spec.slip'), p.specs.slipResistance ?? '—'],
                      [t('product.spec.origin'), p.specs.origin],
                      [t('product.spec.usage'), f.tx(p.specs.usage)],
                    ]}
                  />
                </section>
                <section className="card p-5 text-base">
                  <p>{f.tx(p.description)}</p>
                </section>
                <section className="card p-5">
                  <h2 className="mb-2 text-md font-bold">{t('admin.history')}</h2>
                  <ul className="space-y-1 text-sm">
                    {history.map((h) => (
                      <li key={h.id}>
                        <span className="text-text-muted">{f.dateTime(h.at)}</span> — {h.actorName}:{' '}
                        {h.action} — {h.detail}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
              {actions.length > 0 && (
                <aside className="card h-fit space-y-3 p-5">
                  <Label htmlFor="m-reason">{t('admin.reason')}</Label>
                  <Textarea
                    id="m-reason"
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <p className="text-sm text-text-muted">{t('validation.reasonRequired')}</p>
                  {actions.map((s) => (
                    <Button
                      key={s}
                      block
                      variant={
                        s === 'rejected' || s === 'suspended'
                          ? 'danger'
                          : s === 'published'
                            ? 'primary'
                            : 'secondary'
                      }
                      disabled={reason.trim().length < 5 || (s === 'published' && missing.length > 0)}
                      loading={m.isPending && m.variables === s}
                      onClick={() => m.mutate(s)}
                    >
                      {t(`admin.modAction.${s}`)}
                    </Button>
                  ))}
                </aside>
              )}
            </div>
          </div>
        );
      }}
    </Query>
  );
}
